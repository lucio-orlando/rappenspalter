import { daysBetween, type PlainDate } from './dates.js'
import { counts, type LedgerRow } from './ledger.js'

export const DOUBLE_WITHIN_DAYS = 3
/** Below 20 francs, asking costs more than the refund brings. */
export const DOUBLE_MINIMUM = 2000

export interface DoubleCharge {
  first: LedgerRow
  second: LedgerRow
}

/**
 * Same shop, same amount, within three days. Only the first time: where it happened before, it is
 * a habit, such as two tickets for two people. A refund of that amount settles it.
 */
export function findDoubleCharges(rows: readonly LedgerRow[]): DoubleCharge[] {
  const byShopAndAmount = Map.groupBy(
    rows.filter((r) => counts(r) && r.merchantId && !r.isMissingCard && Math.abs(r.amount) >= DOUBLE_MINIMUM),
    (r) => `${r.merchantId}|${Math.abs(r.amount)}`,
  )
  const found: DoubleCharge[] = []
  for (const group of byShopAndAmount.values()) {
    const sorted = group.toSorted((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    const charges = sorted.filter((r) => r.amount < 0)
    const at = charges.findIndex((charge, i) => i > 0 && daysBetween(charges[i - 1]!.date, charge.date) <= DOUBLE_WITHIN_DAYS)
    if (at < 0) continue
    const [first, second] = [charges[at - 1]!, charges[at]!]
    const isRefunded = (since: PlainDate) => sorted.some((r) => r.amount > 0 && r.date >= since)
    if (second.doubleAnswer !== 'FINE' && !isRefunded(first.date)) found.push({ first, second })
  }
  return found.sort((a, b) => a.second.date.localeCompare(b.second.date) || a.second.id.localeCompare(b.second.id))
}
