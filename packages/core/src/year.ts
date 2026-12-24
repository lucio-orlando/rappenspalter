import { monthOf, monthsUpTo, shiftMonth, type Month } from './dates.js'
import { counts, isSpending, spendByCategory, type CategoryInfo, type LedgerRow } from './ledger.js'
import { sum } from './money.js'

export interface YearChange { categoryId: string; actual: number; before: number; difference: number }

const COMMON_MONTHS = 3
const WORTH_MENTIONING = 10_000
const SHOWN = 6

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
  const compared = new Set(months.flatMap((m) => [m, shiftMonth(m, -12)]))
  const open = rows.filter((r) => counts(r) && compared.has(monthOf(r.date))).flatMap((r) => r.splits.filter((s) => !s.categoryId && s.amount < 0))
  return {
    months: months.length,
    unsorted: sum(open.map((s) => -s.amount)),
    changes: changes.filter((c) => Math.abs(c.difference) >= WORTH_MENTIONING).sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)).slice(0, SHOWN),
  }
}
