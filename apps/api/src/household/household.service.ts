import { Injectable } from '@nestjs/common'
import {
  type CategoryDto, detectSeries, isSpending, knownMonths, lastCompleteMonth, lastFinishedMonth, type LedgerRow, type Month, monthTotals, type MonthTotals,
  monthsBefore, type PlainDate, type Series, shiftMonth, usualOf, verdict, type Verdict,
} from '@rappen/core'
import { Clock } from '../common/clock.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { CategoriesService } from './categories.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'

export interface KnownSeries extends Series {
  key: string
  status: 'CONFIRMED' | 'DISMISSED' | null
  decisionId: string | null
}

/** Everything the two of you share, loaded once per request and handed to the core. */
export interface HouseholdView {
  today: PlainDate
  /** Subcategories are already added up: every row is in a main category. */
  rows: LedgerRow[]
  /** Main categories only. */
  categories: CategoryDto[]
  firstMonth: Month
  /** Last month that is over and was imported to its end. */
  lastCompleteMonth: Month
  hasData: boolean
}

/** Oldest first. Card bills and transfers do not make a month: the partner's are among them, and nobody may learn of those. */
export const monthsWithData = ({ rows }: HouseholdView): Month[] => knownMonths(rows)
/** Those with a finished month, oldest first. */
export const yearsWithData = (view: HouseholdView): string[] => [...new Set(monthsWithData(view).filter((m) => m <= view.lastCompleteMonth).map((m) => m.slice(0, 4)))]

/** Which main category each category counts into. A main one counts into itself. */
const mainCategories = (all: CategoryDto[]) => new Map(all.map((c) => [c.id, c.parentId ?? c.id]))

@Injectable()
export class HouseholdService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly clock: Clock,
    private readonly ownCategories: CategoriesService,
  ) {}

  /** All of them, with subcategories. */
  categories(viewer: Viewer): Promise<CategoryDto[]> {
    return this.ownCategories.list(viewer)
  }

  async view(viewer: Viewer): Promise<HouseholdView> {
    const [detailed, all, lastImport] = await Promise.all([this.reader.sharedRows(viewer), this.categories(viewer), this.reader.lastImport(viewer)])
    // The only place where subcategories disappear. Everything that is calculated from here on knows main categories only.
    const mainOf = mainCategories(all)
    const rows = detailed.map((r) => ({ ...r, splits: r.splits.map((s) => ({ ...s, categoryId: s.categoryId && (mainOf.get(s.categoryId) ?? s.categoryId) })) }))
    const categories = all.filter((c) => !c.parentId)
    const today = this.clock.today()
    const months = knownMonths(rows)
    return {
      today,
      rows,
      categories,
      firstMonth: months[0] ?? lastCompleteMonth(today),
      lastCompleteMonth: months.length ? lastFinishedMonth(months.at(-1)!, today, lastImport) : lastCompleteMonth(today),
      hasData: rows.length > 0,
    }
  }

  async series(viewer: Viewer, view: HouseholdView): Promise<KnownSeries[]> {
    const dataThrough = new Map<string, PlainDate>()
    for (const row of view.rows) {
      if (row.date > (dataThrough.get(row.accountId) ?? '')) dataThrough.set(row.accountId, row.date)
    }
    const decisions = await this.prisma.recurringSeries.findMany({
      where: { householdId: viewer.householdId },
      select: { id: true, merchantId: true, interval: true, typicalAmount: true, status: true },
    })
    const noBill = new Set(view.categories.filter((c) => !isSpending(c)).map((c) => c.id))
    const flexible = new Set(view.categories.filter((c) => c.kind === 'FLEXIBLE').map((c) => c.id))
    const seen = new Map<string, number>()
    return detectSeries(view.rows, dataThrough)
      .filter((s) => !s.categoryId || !noBill.has(s.categoryId))
      // Two trips to Ikea three months apart are not a quarterly bill.
      .filter((s) => !(s.amountKind === 'variable' && s.payments.length === 2 && flexible.has(s.categoryId ?? '')))
      .map((s) => {
        const base = `${s.merchantId}.${s.interval}`
        const nth = (seen.get(base) ?? 0) + 1
        seen.set(base, nth)
        // The same shop can have two bills, so the closest amount decides which one was meant.
        const decision = decisions
          .filter((d) => d.merchantId === s.merchantId && d.interval === s.interval)
          .filter((d) => Math.abs(d.typicalAmount - s.typicalAmount) * 2 <= Math.max(d.typicalAmount, s.typicalAmount))
          .sort((a, b) => Math.abs(a.typicalAmount - s.typicalAmount) - Math.abs(b.typicalAmount - s.typicalAmount))[0]
        return { ...s, key: nth === 1 ? base : `${base}.${nth}`, status: decision?.status ?? null, decisionId: decision?.id ?? null }
      })
  }

  /** Same numbers for both people: shared rows, plus private totals once a month is closed. */
  async history(viewer: Viewer, view: HouseholdView, last: Month, count: number): Promise<MonthTotals[]> {
    const { closed, mine, partner } = await this.reader.privateTotals(viewer)
    const months: Month[] = []
    for (let m = shiftMonth(last, 1 - count); m <= last; m = shiftMonth(m, 1)) if (m >= view.firstMonth) months.push(m)
    return months.map((m) =>
      monthTotals(view.rows, view.categories, m, closed.has(m) ? (mine.get(m) ?? 0) + (partner.get(m) ?? 0) : 0),
    )
  }

  /** What was kept in a usual month before this one. The history has to reach back that far. */
  usualKept(view: HouseholdView, history: readonly MonthTotals[], month: Month): number | null {
    const before = new Set(monthsBefore(view.rows, month))
    return usualOf(history.filter((m) => before.has(m.month)).map((m) => m.kept))
  }

  /** What both answers together say about a shop or category. Uses months both have finished, of one year if it is given. */
  async verdicts(viewer: Viewer, year?: string): Promise<{ merchants: Map<string, Verdict>; categories: Map<string, Verdict>; unloved: Set<string> }> {
    const [ratings, closed, users, categories] = await Promise.all([
      this.reader.sharedRatings(viewer),
      this.reader.closedMonths(viewer),
      this.prisma.user.findMany({ where: { householdId: viewer.householdId }, select: { id: true }, orderBy: { id: 'asc' } }),
      this.categories(viewer),
    ])
    const mainOf = mainCategories(categories)
    const [a, b] = users
    const result = { merchants: new Map<string, Verdict>(), categories: new Map<string, Verdict>(), unloved: new Set<string>() }
    if (!a || !b) return result
    const collect = (keyOf: (r: (typeof ratings)[number]) => string | null | undefined) => {
      const scores = new Map<string, { [userId: string]: number[] }>()
      for (const rating of ratings) {
        const key = keyOf(rating)
        if (!key || !rating.checkIn || !closed.has(rating.checkIn.month) || (year && !rating.checkIn.month.startsWith(year))) continue
        const entry = scores.get(key) ?? {}
        ;(entry[rating.userId] ??= []).push(rating.score)
        scores.set(key, entry)
      }
      return [...scores].flatMap(([key, s]) => {
        const result = verdict(s[a.id] ?? [], s[b.id] ?? [])
        return result ? [[key, result] as const] : []
      })
    }
    result.merchants = new Map(collect((r) => r.transaction.merchantId))
    result.categories = new Map(collect((r) => mainOf.get(r.transaction.splits[0]?.categoryId ?? '')))
    const latest = new Map<string, Map<string, number>>()
    for (const r of ratings) {
      if (r.checkIn || !r.transaction.merchantId) continue
      const answers = latest.get(r.transaction.merchantId) ?? new Map<string, number>()
      latest.set(r.transaction.merchantId, answers.set(r.userId, r.score))
    }
    for (const [merchantId, answers] of latest) {
      if (answers.get(a.id) === 0 && answers.get(b.id) === 0) result.unloved.add(merchantId)
    }
    return result
  }
}
