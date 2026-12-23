import { daysBetween } from './dates.js'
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
 * a habit, such as two tickets for two people. A refund of that amount settles one charge.
 */
export function findDoubleCharges(rows: readonly LedgerRow[]): DoubleCharge[] {
  const byShopAndAmount = Map.groupBy(
    rows.filter((r) => counts(r) && r.merchantId && !r.isMissingCard && Math.abs(r.amount) >= DOUBLE_MINIMUM),
    (r) => `${r.merchantId}|${Math.abs(r.amount)}`,
  )
  const found: DoubleCharge[] = []
  for (const group of byShopAndAmount.values()) {
    if (group.some((r) => r.doubleAnswer === 'FINE')) continue
    const sorted = group.toSorted((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    let charges = sorted.filter((r) => r.amount < 0)
    for (const refund of sorted.filter((r) => r.amount > 0)) {
      const settled = pairs(charges).findLast(({ first }) => first.date <= refund.date)
      if (settled) charges = charges.filter((r) => r !== settled.second)
    }
    const [open] = pairs(charges)
    if (open) found.push(open)
  }
  return found.sort((a, b) => a.second.date.localeCompare(b.second.date) || a.second.id.localeCompare(b.second.id))
}

const pairs = (charges: LedgerRow[]): DoubleCharge[] =>
  charges.slice(1).flatMap((second, i) => {
    const first = charges[i]!
    return daysBetween(first.date, second.date) <= DOUBLE_WITHIN_DAYS ? [{ first, second }] : []
  })
