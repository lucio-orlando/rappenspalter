import { monthOf, monthsUpTo, shiftMonth, type Month } from './dates.js'
import type { CategoryTrendDto, TrendDto } from './dto.js'
import { counts, isSpending, spendByCategory, type CategoryInfo, type LedgerRow, type MonthlySpend } from './ledger.js'
import { median, sum } from './money.js'
import { usualOf } from './usual.js'

/** What a month costs now, against the months before it. Positive means more. */
export interface TrendChange { now: number; before: number; difference: number; months: number }

/** The months at the end that stand for now. */
export const TREND_NOW = 3
const BEFORE = 6
const WORTH_MENTIONING = 4000
const SHOPS = 8

/** The middle of the last three months against the middle of up to six before, so that one yearly bill is no trend. Null with fewer than three before. */
export function trendChange(spend: MonthlySpend, known: ReadonlySet<Month>, last: Month): TrendChange | null {
  // A month without any row is a missing file, not a month without spending.
  const amounts = monthsUpTo(last, 24).filter((m) => known.has(m)).map((m) => spend.get(m) ?? 0)
  const earlier = amounts.slice(0, -TREND_NOW).slice(-BEFORE)
  const before = usualOf(earlier)
  if (before === null) return null
  const now = median(amounts.slice(-TREND_NOW))
  const difference = now - before
  const matters = Math.abs(difference) >= WORTH_MENTIONING && Math.abs(difference) * 10 >= Math.abs(before)
    // Bills that happened to land in two of the three months are over by the latest one.
    && Math.sign(amounts.at(-1)! - before) === Math.sign(difference)
  return { now, before, difference: matters ? difference : 0, months: earlier.length }
}

const larger = (a: { amounts: number[] }, b: { amounts: number[] }) => sum(b.amounts) - sum(a.amounts)
const isUsed = ({ amounts }: { amounts: number[] }) => amounts.some((a) => a !== 0)

/** Every category with spending in these months, the largest first. */
export function categoryTrends(rows: readonly LedgerRow[], categories: readonly CategoryInfo[], months: readonly Month[], known: ReadonlySet<Month>, last: Month): CategoryTrendDto[] {
  const spend = spendByCategory(rows)
  return categories
    .filter(isSpending)
    .map(({ id }) => {
      const own = spend.get(id) ?? new Map<Month, number>()
      return { categoryId: id, amounts: months.map((m) => own.get(m) ?? 0), change: trendChange(own, known, last) }
    })
    .filter(isUsed)
    .sort(larger)
}

/** One category with everything below it, or one subcategory. The rows must still know their subcategories. */
export function categoryTrend(
  rows: readonly LedgerRow[],
  categories: readonly (CategoryInfo & { parentId: string | null })[],
  id: string,
  months: readonly Month[],
  known: ReadonlySet<Month>,
  last: Month,
): TrendDto {
  const below = categories.filter((c) => c.parentId === id)
  const inside = new Set([id, ...below.map((c) => c.id)])
  const all: MonthlySpend = new Map()
  const parts = new Map<string, MonthlySpend>()
  const shops = new Map<string, { merchantId: string | null; name: string; count: number; spend: MonthlySpend }>()
  const shown = new Set(months)
  const add = (to: MonthlySpend, month: Month, amount: number) => to.set(month, (to.get(month) ?? 0) + amount)
  for (const row of rows) {
    const own = counts(row) ? row.splits.filter((s) => s.categoryId && inside.has(s.categoryId)) : []
    if (!own.length) continue
    const month = monthOf(row.date)
    const amount = -sum(own.map((s) => s.amount))
    add(all, month, amount)
    if (!shown.has(month)) continue
    for (const split of own) {
      const part = parts.get(split.categoryId!) ?? new Map<Month, number>()
      parts.set(split.categoryId!, part)
      add(part, month, -split.amount)
    }
    const key = row.merchantId ?? row.merchantName
    const shop = shops.get(key) ?? { merchantId: row.merchantId, name: row.merchantName, count: 0, spend: new Map() }
    shops.set(key, shop)
    add(shop.spend, month, amount)
    // A refund is no purchase.
    if (amount > 0) shop.count++
  }
  const over = (spend: MonthlySpend) => months.map((m) => spend.get(m) ?? 0)
  const allShops = [...shops.values()]
    .map(({ spend, ...shop }) => ({ ...shop, amounts: over(spend) }))
    .filter(isUsed)
    .sort((a, b) => larger(a, b) || a.name.localeCompare(b.name))
  return {
    categoryId: id,
    months: [...months],
    missing: months.filter((m) => !known.has(m)),
    amounts: over(all),
    before: months.map((m) => shiftMonth(m, -12)).map((m) => (known.has(m) ? (all.get(m) ?? 0) : null)),
    usual: median(months.filter((m) => known.has(m)).map((m) => all.get(m) ?? 0)),
    change: trendChange(all, known, last),
    parts: below.some((c) => parts.has(c.id)) ? [...parts].map(([categoryId, spend]) => ({ categoryId, amounts: over(spend) })).filter(isUsed).sort(larger) : [],
    shops: allShops.slice(0, SHOPS),
    moreShops: Math.max(0, allShops.length - SHOPS),
  }
}
