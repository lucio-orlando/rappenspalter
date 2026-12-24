import { lastCompleteMonth, type Month, monthOf, monthsUpTo, type PlainDate, shiftMonth } from './dates.js'
import { counts, type LedgerRow } from './ledger.js'
import { median } from './money.js'

const LOOK_BACK = 6
/** Fewer months say nothing about what is usual. */
const LEAST = 3

/** Months with something in them, oldest first. A month without any row is a missing file, not a month without spending. */
export const knownMonths = (rows: readonly LedgerRow[]): Month[] => [...new Set(rows.filter(counts).map((r) => monthOf(r.date)))].sort()

/** The months that show what is usual: those with data among the six before. */
export function monthsBefore(rows: readonly LedgerRow[], month: Month): Month[] {
  const known = new Set(knownMonths(rows))
  return monthsUpTo(shiftMonth(month, -1), LOOK_BACK).filter((m) => known.has(m))
}

/** The middle of what the months before had, so that one unusual month changes nothing. */
export const usualOf = (amounts: readonly number[]): number | null => (amounts.length < LEAST ? null : median(amounts))

/**
 * The last month that is over and imported to its end. Files from the 3rd of a month hold only its first days, and those must
 * not pass for a whole month. So its newest month counts once something newer is there, or was looked for after its end.
 */
export function lastFinishedMonth(newest: Month, today: PlainDate, lastImport: PlainDate | null): Month {
  const calendar = lastCompleteMonth(today)
  if (newest > calendar) return calendar
  return lastImport !== null && monthOf(lastImport) <= newest ? shiftMonth(newest, -1) : newest
}
