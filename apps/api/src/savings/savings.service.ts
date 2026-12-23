import { Injectable } from '@nestjs/common'
import {
  type ExperimentDto, measureExperiment, monthOf, monthsBetween, type SavingsDto, spendByCategory, suggest, type Suggestion, sum,
} from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView } from '../household/household.service.js'

export interface ExperimentInput {
  title: string
  categoryId: string
  watchedCategoryIds: string[]
  suggestionKey: string | null
}

@Injectable()
export class SavingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
  ) {}

  async savings(viewer: Viewer, loaded?: HouseholdView): Promise<SavingsDto> {
    const view = loaded ?? (await this.household.view(viewer))
    const experiments = await this.experiments(viewer, view)
    return {
      measured: sum(experiments.filter((e) => e.result.outcome === 'proven').map((e) => e.result.net)),
      experiments,
      suggestions: await this.suggestions(viewer, view, experiments),
      nextStartMonth: monthOf(view.today),
    }
  }

  private async experiments(viewer: Viewer, view: HouseholdView): Promise<ExperimentDto[]> {
    const records = await this.prisma.experiment.findMany({
      where: { householdId: viewer.householdId, status: { not: 'DECLINED' } },
      select: { id: true, title: true, categoryId: true, status: true, startMonth: true, watchedCategoryIds: true, excludedMonths: true },
      orderBy: { startMonth: 'desc' },
    })
    const spend = spendByCategory(view.rows)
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
        firstMonth: view.firstMonth,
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
      firstMonth: view.firstMonth,
      lastCompleteMonth: view.lastCompleteMonth,
      today: view.today,
    })
  }

  async start(viewer: Viewer, input: ExperimentInput): Promise<void> {
    const view = await this.household.view(viewer)
    const ids = new Set(view.categories.filter((c) => c.kind !== 'INCOME').map((c) => c.id))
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
    const { suggestions } = await this.savings(viewer, view)
    const suggestion = suggestions.find((s) => s.key === key)
    if (!suggestion) throw notFound()
    await this.prisma.experiment.create({
      data: {
        householdId: viewer.householdId, status: 'DECLINED', title: suggestion.type, categoryId: suggestion.categoryId,
        suggestionKey: key, decidedOn: view.today,
      },
    })
  }
}

const isRunning = (e: ExperimentDto) => !e.stopped && (e.result.outcome === 'running' || e.result.outcome === 'too-early')
