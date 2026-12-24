import { bookingShopKey } from './booking-key.js'
import type { PlainDate } from './dates.js'
import type { ParsedRow } from './parsed.js'

export const dedupeKey = (accountId: string, row: { date: PlainDate; amount: number; currency: string; text: string }) =>
  [accountId, row.date, row.amount, row.currency, bookingShopKey(row.text)].join('|')

export interface KnownRow {
  bankRef: string | null
  dedupeKey: string
  date: PlainDate
  amount: number
  /** From the same kind of file. The other kind can give the same booking another reference. */
  sameFormat: boolean
}

/** Rows by some key, each given out once, also when it is found by another key in between. */
class Pool {
  private readonly rows = new Map<string, KnownRow[]>()
  constructor(private readonly used: Set<KnownRow>) {}
  add(key: string, row: KnownRow) {
    const same = this.rows.get(key)
    if (same) same.push(row)
    else this.rows.set(key, [row])
  }
  take(key: string): boolean {
    const same = this.rows.get(key) ?? []
    for (let row = same.pop(); row; row = same.pop()) {
      if (this.used.has(row)) continue
      this.used.add(row)
      return true
    }
    return false
  }
}

/**
 * Splits a file into rows we already have and rows we do not.
 * It counts instead of just looking up: two identical coffees on one day are both real,
 * and importing them again adds nothing.
 */
export function splitKnown<T extends ParsedRow>(accountId: string, incoming: readonly T[], known: readonly KnownRow[]) {
  const used = new Set<KnownRow>()
  const [byRef, byKey, anyKey] = [new Pool(used), new Pool(used), new Pool(used)]
  // Banks use the reference of a standing order or QR bill again every month, so it needs the day.
  const refKey = (row: { bankRef: string | null; date: PlainDate; amount: number }) => `${row.bankRef}|${row.date}|${row.amount}`
  for (const row of known) {
    if (row.bankRef) byRef.add(refKey(row), row)
    if (!row.bankRef || !row.sameFormat) byKey.add(row.dedupeKey, row)
    anyKey.add(row.dedupeKey, row)
  }
  const keyed = incoming.map((row) => ({ row, key: dedupeKey(accountId, row) }))
  // References first, for all of them, so that a row found by its text is not one that another reference stands for.
  const found = new Set(keyed.filter(({ row }) => row.bankRef && byRef.take(refKey(row))))
  // The reference decides. Without a match, the row may still have come from a file without one, or from the other kind.
  for (const one of keyed) if (!found.has(one) && (one.row.bankRef ? byKey : anyKey).take(one.key)) found.add(one)
  return {
    fresh: keyed.filter((one) => !found.has(one)).map(({ row, key }) => ({ ...row, dedupeKey: key })),
    already: keyed.filter((one) => found.has(one)).map(({ row }) => row),
  }
}
