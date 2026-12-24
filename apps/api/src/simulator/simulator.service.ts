import { Injectable } from '@nestjs/common'
import {
  isIncomePart, type Month, monthOf, monthsUpTo, REGULAR_INCOME, type ScenarioChange, type ScenarioDto, type SimulationBase, type SimulatorDto, sum, typicalIncome,
} from '@rappen/core'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService } from '../household/household.service.js'

const UNSORTED = 'unsorted'
/** Closed private totals: part of the month, without saying what they were for. */
const PRIVATE = 'private'
const OTHER_INCOME = 'other-income'

@Injectable()
export class SimulatorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
  ) {}

  async simulator(viewer: Viewer): Promise<SimulatorDto> {
    const view = await this.household.view(viewer)
    const byId = new Map(view.categories.map((c) => [c.id, c]))
    const months = monthsUpTo(view.lastCompleteMonth, 12).filter((m) => m >= view.firstMonth)
    const series = (await this.household.series(viewer, view)).filter(
      (s) => s.status !== 'DISMISSED' && s.categoryId && !s.possiblyEnded && s.payments.some((p) => months.includes(monthOf(p.date))),
    )
    const base: SimulationBase = { months: months.map((month) => ({ month, income: {}, categories: {}, bills: {} })), bills: {} }
    const at = new Map(base.months.map((m) => [m.month, m]))
    const add = (target: Record<string, number>, key: string, amount: number) => (target[key] = (target[key] ?? 0) + amount)

    // Somebody who pays in enough months counts as a source of income.
    const paidIn = new Map<string, Set<Month>>()
    for (const row of view.rows) {
      if (row.kind !== 'NORMAL' || !row.merchantId || !at.has(monthOf(row.date))) continue
      if (row.splits.some((s) => isIncomePart(s, byId))) {
        paidIn.set(row.merchantId, (paidIn.get(row.merchantId) ?? new Set()).add(monthOf(row.date)))
      }
    }
    const sources = new Map<string, string>()
    for (const row of view.rows) {
      const month = at.get(monthOf(row.date))
      if (!month || row.kind !== 'NORMAL') continue
      for (const split of row.splits) {
        if (isIncomePart(split, byId)) {
          const regular = row.merchantId && (paidIn.get(row.merchantId)?.size ?? 0) >= REGULAR_INCOME
          const source = regular ? row.merchantId! : OTHER_INCOME
          if (regular) sources.set(source, row.merchantName)
          add(month.income, source, split.amount)
        } else if (byId.get(split.categoryId ?? '')?.kind !== 'INVESTED') add(month.categories, split.categoryId ?? UNSORTED, -split.amount)
      }
    }
    for (const m of await this.household.history(viewer, view, view.lastCompleteMonth, 12)) {
      const month = at.get(m.month)
      if (month && m.private) add(month.categories, PRIVATE, m.private)
    }
    for (const s of series) {
      const payments: Record<Month, number> = {}
      for (const p of s.payments) {
        const month = at.get(monthOf(p.date))
        if (!month) continue
        add(month.bills, s.key, p.amount)
        add(payments, month.month, 1)
      }
      base.bills[s.key] = { categoryId: s.categoryId!, payments }
    }
    return {
      base,
      incomeSources: [...sources].map(([id, name]) => ({ id, name, typical: typicalIncome(base, id) })).sort((a, b) => b.typical - a.typical),
      bills: series.map((s) => ({ id: s.key, name: s.merchantName, categoryId: s.categoryId!, perPayment: s.typicalAmount, interval: s.interval })),
      categories: view.categories
        .filter((c) => c.kind === 'FLEXIBLE')
        .map((c) => ({ id: c.id, typical: Math.round(sum(base.months.map((m) => m.categories[c.id] ?? 0)) / Math.max(1, base.months.length)) }))
        .filter((c) => c.typical > 0),
      scenarios: await this.scenarios(viewer),
    }
  }

  private async scenarios(viewer: Viewer): Promise<ScenarioDto[]> {
    const records = await this.prisma.scenario.findMany({
      where: { householdId: viewer.householdId },
      select: { id: true, name: true, startBalance: true, changes: true },
      orderBy: { updatedAt: 'desc' },
    })
    return records.map((r) => ({ ...r, changes: r.changes as unknown as ScenarioChange[] }))
  }

  async create(viewer: Viewer, input: Omit<ScenarioDto, 'id'>): Promise<ScenarioDto> {
    const { id } = await this.prisma.scenario.create({ data: { householdId: viewer.householdId, ...input }, select: { id: true } })
    return { id, ...input }
  }
  async update(id: string, input: Omit<ScenarioDto, 'id'>): Promise<ScenarioDto> {
    await this.prisma.scenario.update({ where: { id }, data: input })
    return { id, ...input }
  }
  async delete(id: string) {
    await this.prisma.scenario.delete({ where: { id } })
  }
}
