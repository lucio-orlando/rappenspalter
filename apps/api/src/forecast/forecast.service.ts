import { Injectable } from '@nestjs/common'
import {
  type ForecastDto, median, type Month, monthOf, monthsUpTo, type PlanInput, shiftMonth, sum, upcoming, USUAL_MONTHS, usualMonth,
} from '@rappen/core'
import { Clock } from '../common/clock.js'
import { notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView, monthsWithData } from '../household/household.service.js'

/** Money that arrives in three different months is regular. */
const REGULAR = 3

@Injectable()
export class ForecastService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
    private readonly clock: Clock,
  ) {}

  /** What is entered, and what the imports say. The screen adds it up, so that it can answer while somebody types. */
  async get(viewer: Viewer): Promise<ForecastDto> {
    const [view, { plan, users, accounts }] = await Promise.all([
      this.household.view(viewer),
      this.prisma.household.findUniqueOrThrow({
        where: { id: viewer.householdId },
        select: {
          plan: true,
          users: { select: { id: true, name: true, salary: true, salaryPayments: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }] },
          accounts: { select: { id: true, ownerId: true } },
        },
      }),
    ])
    const from = shiftMonth(monthOf(view.today), 1)
    const irregular = (await this.household.series(viewer, view)).filter((s) => s.status === 'CONFIRMED' && s.interval !== 'monthly')
    // A month without a file would look like one that cost nothing.
    const known = new Set(monthsWithData(view))
    const history = (await this.household.history(viewer, view, view.lastCompleteMonth, USUAL_MONTHS)).filter((m) => known.has(m.month))
    // Those bills come back below, in the month they are due.
    const irregularIn = (month: Month) => sum(irregular.flatMap((s) => s.payments).filter((p) => monthOf(p.date) === month).map((p) => p.amount))
    const months = monthsUpTo(shiftMonth(from, 11), 12)
    const sources = incomeSources(view, new Map(accounts.map((a) => [a.id, a.ownerId])))
    return {
      from,
      people: users.map((user) => ({
        id: user.id,
        name: user.name,
        salary: user.salary,
        payments: user.salaryPayments === 13 ? 13 : 12,
        sources: sources.filter((s) => s.ownerId === user.id || s.ownerId === null).map(({ name, amount }) => ({ name, amount })),
      })),
      otherIncome: plan?.otherIncome ?? null,
      spending: plan?.spending ?? null,
      balance: plan?.balance ?? null,
      balanceDate: plan?.balanceDate ?? null,
      usual: {
        // Nothing found is not the same as earning nothing.
        income: usualMonth(history.map((m) => m.income)) || null,
        spending: usualMonth(history.map((m) => m.fixed + m.flexible + m.unsorted + m.private - irregularIn(m.month))),
        months: history.length,
      },
      bills: irregular
        .filter((s) => !s.possiblyEnded)
        .flatMap((s) => upcoming(s, months).map(({ month, amount }) => ({ month, name: s.merchantName, amount })))
        .sort((a, b) => a.month.localeCompare(b.month) || b.amount - a.amount),
    }
  }

  async save({ householdId }: Viewer, plan: PlanInput): Promise<void> {
    const ids = [...new Set(plan.people.map((p) => p.id))]
    if ((await this.prisma.user.count({ where: { householdId, id: { in: ids } } })) !== plan.people.length) throw notFound()
    const today = this.clock.today()
    const before = await this.prisma.plan.findUnique({ where: { householdId }, select: { balance: true, balanceDate: true } })
    const data = {
      otherIncome: plan.otherIncome,
      spending: plan.spending,
      balance: plan.balance,
      // The day belongs to the number, not to the click on Save.
      balanceDate: plan.balance === null ? null : plan.balance === before?.balance ? before.balanceDate : today,
    }
    await this.prisma.$transaction([
      ...plan.people.map((p) => this.prisma.user.update({ where: { id: p.id }, data: { salary: p.salary, salaryPayments: p.payments }, select: { id: true } })),
      this.prisma.plan.upsert({ where: { householdId }, create: { householdId, ...data }, update: data, select: { householdId: true } }),
    ])
  }
}

/** Who pays in regularly, from shared rows, and into whose account. The largest first. */
function incomeSources(view: HouseholdView, ownerOf: ReadonlyMap<string, string | null>) {
  const kinds = new Map(view.categories.map((c) => [c.id, c.kind]))
  const recent = new Set(monthsUpTo(view.lastCompleteMonth, 12))
  const found = new Map<string, { name: string; ownerId: string | null; months: Map<Month, number> }>()
  for (const row of view.rows) {
    const month = monthOf(row.date)
    if (row.kind !== 'NORMAL' || !row.merchantId || !recent.has(month)) continue
    const amount = sum(row.splits.filter((s) => (s.categoryId ? kinds.get(s.categoryId) === 'INCOME' : s.amount > 0)).map((s) => s.amount))
    if (amount <= 0) continue
    const ownerId = ownerOf.get(row.accountId) ?? null
    const key = `${row.merchantId}|${ownerId}`
    const source = found.get(key) ?? { name: row.merchantName, ownerId, months: new Map<Month, number>() }
    source.months.set(month, (source.months.get(month) ?? 0) + amount)
    found.set(key, source)
  }
  return [...found.values()]
    .filter((s) => s.months.size >= REGULAR)
    .map(({ name, ownerId, months }) => ({ name, ownerId, amount: median([...months.values()]) }))
    .sort((a, b) => b.amount - a.amount)
}
