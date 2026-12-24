import { monthOf, monthsUpTo, shiftMonth, type Month } from './dates.js'
import type { YearDto } from './dto.js'
import { counts, isSpending, isSpentPart, spendByCategory, type CategoryInfo, type LedgerRow } from './ledger.js'
import { sum } from './money.js'

export interface YearChange { categoryId: string; actual: number; before: number; difference: number }

const COMMON_MONTHS = 3
const WORTH_MENTIONING = 10_000
const SHOWN = 6
const WORTH_SHOWN = 6

/** Compares only months both years have. Null with fewer than 3. `unsorted` went out in them, in either year, and is in no category. */
export function yearChanges(
  rows: readonly LedgerRow[],
  categories: readonly CategoryInfo[],
  year: string,
  first: Month,
  last: Month,
): { months: number; changes: YearChange[]; unsorted: number } | null {
  // A month without any row is a missing file, not a month without spending.
  const seen = new Set(rows.filter(counts).map((r) => monthOf(r.date)))
  const has = (month: Month) => month >= first && month <= last && seen.has(month)
  const months = monthsUpTo(`${year}-12`, 12).filter((m) => has(m) && has(shiftMonth(m, -12)))
  if (months.length < COMMON_MONTHS) return null
  const spend = spendByCategory(rows)
  const changes = categories.filter(isSpending).map(({ id }) => {
    const of = (m: Month) => spend.get(id)?.get(m) ?? 0
    const actual = sum(months.map(of))
    const before = sum(months.map((m) => of(shiftMonth(m, -12))))
    return { categoryId: id, actual, before, difference: actual - before }
  })
  const byId = new Map(categories.map((c) => [c.id, c]))
  const compared = new Set(months.flatMap((m) => [m, shiftMonth(m, -12)]))
  const open = rows.filter((r) => counts(r) && compared.has(monthOf(r.date))).flatMap((r) => r.splits.filter((s) => !s.categoryId && isSpentPart(s, byId)))
  return {
    months: months.length,
    unsorted: sum(open.map((s) => -s.amount)),
    changes: changes.filter((c) => Math.abs(c.difference) >= WORTH_MENTIONING).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)).slice(0, SHOWN),
  }
}

type Worth = YearDto['worth'][number]

/** The shops with a verdict, and what was spent there in these months. */
export function worthIt(rows: readonly LedgerRow[], categories: readonly CategoryInfo[], months: ReadonlySet<Month>, verdicts: ReadonlyMap<string, Worth['verdict']>): Worth[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const shops = new Map<string, Worth>()
  for (const row of rows) {
    const verdict = row.merchantId ? verdicts.get(row.merchantId) : undefined
    if (!verdict || !counts(row) || !months.has(monthOf(row.date))) continue
    const amount = -sum(row.splits.filter((s) => isSpentPart(s, byId)).map((s) => s.amount))
    const shop = shops.get(row.merchantId!) ?? { merchantName: row.merchantName, verdict, spent: 0 }
    shops.set(row.merchantId!, { ...shop, spent: shop.spent + amount })
  }
  return [...shops.values()]
    .filter((s) => s.spent > 0)
    .sort((a, b) => b.spent - a.spent || a.merchantName.localeCompare(b.merchantName))
    .slice(0, WORTH_SHOWN)
}
