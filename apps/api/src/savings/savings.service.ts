import { Injectable } from '@nestjs/common'
import {
  type ExperimentDto, isRunning, isSpending, measureExperiment, monthOf, monthsBetween, type SavingsDto, spendByCategory, suggest, type Suggestion, sum, unlessWaiting,
} from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { SortAgain } from '../ledger/sort-again.js'
import { HouseholdService, type HouseholdView, monthsWithData } from '../household/household.service.js'

export interface ExperimentInput {
  title: string
  categoryId: string
  watchedCategoryIds: string[]
  suggestionKey: string | null
}

/** What was given up early proves nothing, whatever the months after it cost. */
export const provenBy = (experiments: readonly ExperimentDto[]): number => sum(experiments.filter((e) => !e.stopped && e.result.outcome === 'proven').map((e) => e.result.net))

@Injectable()
export class SavingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
    private readonly sortAgain: SortAgain,
  ) {}

  async savings(viewer: Viewer, loaded?: HouseholdView): Promise<SavingsDto> {
    const view = loaded ?? (await this.household.view(viewer))
    const measured = await this.experiments(viewer, view)
    const experiments = await this.withoutWaiting(viewer, measured)
    return {
      measured: provenBy(experiments),
      experiments,
      suggestions: await this.suggestions(viewer, view, experiments),
      nextStartMonth: monthOf(view.today),
    }
  }

  /** Only the ideas. They do not depend on whether an experiment has a verdict. */
  async ideas(viewer: Viewer, view: HouseholdView): Promise<Suggestion[]> {
    return this.suggestions(viewer, view, await this.experiments(viewer, view))
  }

  /** Looks at the rows that wait to be sorted again, as far back as the experiments look. */
  private async withoutWaiting(viewer: Viewer, experiments: ExperimentDto[]): Promise<ExperimentDto[]> {
    const [first] = experiments.filter((e) => e.result.outcome !== 'too-early').flatMap((e) => e.result.points.map((p) => p.month)).sort()
    if (!first) return experiments
    const waiting = await this.sortAgain.waiting(viewer, `${first}-01`)
    return experiments.map((e) => ({ ...e, result: unlessWaiting(e.result, [e.categoryId, ...e.watchedCategoryIds], waiting) }))
  }

  private async experiments(viewer: Viewer, view: HouseholdView): Promise<ExperimentDto[]> {
    const records = await this.prisma.experiment.findMany({
      where: { householdId: viewer.householdId, status: { not: 'DECLINED' } },
      select: { id: true, title: true, categoryId: true, status: true, startMonth: true, watchedCategoryIds: true, excludedMonths: true },
      orderBy: { startMonth: 'desc' },
    })
    const spend = spendByCategory(view.rows)
    const known = new Set(monthsWithData(view))
    return records.map((e) => ({
      id: e.id,
      title: e.title,
      categoryId: e.categoryId!,
      startMonth: e.startMonth!,
      stopped: e.status === 'STOPPED',
      watchedCategoryIds: e.watchedCategoryIds,
      excludedMonths: e.excludedMonths,
      result: measureExperiment({
        spend: spend.get(e.categoryId!) ?? new Map(),
        watched: e.watchedCategoryIds.map((categoryId) => ({ categoryId, spend: spend.get(categoryId) ?? new Map() })),
        startMonth: e.startMonth!,
        excludedMonths: e.excludedMonths,
        known,
        lastCompleteMonth: view.lastCompleteMonth,
      }),
    }))
  }

  private async suggestions(viewer: Viewer, view: HouseholdView, experiments: ExperimentDto[]): Promise<Suggestion[]> {
    if (!view.hasData) return []
    const [series, verdicts, declined] = await Promise.all([
      this.household.series(viewer, view),
      this.household.verdicts(viewer),
      this.prisma.experiment.findMany({
        where: { householdId: viewer.householdId, status: 'DECLINED', suggestionKey: { not: null } },
        select: { suggestionKey: true, decidedOn: true },
      }),
    ])
    return suggest({
      rows: view.rows,
      categories: view.categories,
      series: series.filter((s) => s.status !== 'DISMISSED'),
      unlovedMerchantIds: verdicts.unloved,
      merchantVerdicts: verdicts.merchants,
      categoryVerdicts: verdicts.categories,
      declined: declined.map((d) => ({ key: d.suggestionKey!, on: d.decidedOn })),
      busyCategoryIds: new Set(experiments.filter(isRunning).map((e) => e.categoryId)),
      lastCompleteMonth: view.lastCompleteMonth,
      today: view.today,
    })
  }

  async start(viewer: Viewer, input: ExperimentInput): Promise<void> {
    const view = await this.household.view(viewer)
    const ids = new Set(view.categories.filter(isSpending).map((c) => c.id))
    if (![input.categoryId, ...input.watchedCategoryIds].every((id) => ids.has(id))) throw notFound()
    const involved = [input.categoryId, ...input.watchedCategoryIds]
    if (new Set(involved).size !== involved.length) throw new AppError('invalid')
    const experiments = await this.experiments(viewer, view)
    if (experiments.some((e) => e.categoryId === input.categoryId && isRunning(e))) throw new AppError('already-running')
    const startMonth = monthOf(view.today)
    if (monthsBetween(view.firstMonth, startMonth) < 3) throw new AppError('baseline-too-short')
    await this.prisma.experiment.create({
      data: { householdId: viewer.householdId, status: 'RUNNING', startMonth, decidedOn: view.today, ...input },
    })
  }

  async stop(id: string) {
    await this.prisma.experiment.update({ where: { id }, data: { status: 'STOPPED' } })
  }

  async excludeMonth(id: string, month: string, excluded: boolean) {
    const { excludedMonths } = await this.prisma.experiment.findUniqueOrThrow({ where: { id }, select: { excludedMonths: true } })
    const rest = excludedMonths.filter((m) => m !== month)
    await this.prisma.experiment.update({ where: { id }, data: { excludedMonths: excluded ? [...rest, month].sort() : rest } })
  }

  async decline(viewer: Viewer, key: string) {
    const view = await this.household.view(viewer)
    const suggestion = (await this.ideas(viewer, view)).find((s) => s.key === key)
    if (!suggestion) throw notFound()
    await this.prisma.experiment.create({
      data: {
        householdId: viewer.householdId, status: 'DECLINED', title: suggestion.type, categoryId: suggestion.categoryId,
        suggestionKey: key, decidedOn: view.today,
      },
    })
  }
}
