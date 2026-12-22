import type { PlainDate } from './dates.js'
import { cleanMerchant } from './merchant.js'
import type { ParsedRow } from './parsed.js'

export const dedupeKey = (accountId: string, row: { date: PlainDate; amount: number; currency: string; text: string }) =>
  [accountId, row.date, row.amount, row.currency, cleanMerchant(row.text).key].join('|')

export interface KnownRow {
  bankRef: string | null
  dedupeKey: string
  amount: number
}

class Pool {
  private counts = new Map<string, number>()
  add(key: string) {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
  }
  take(key: string): boolean {
    const left = this.counts.get(key) ?? 0
    if (left === 0) return false
    this.counts.set(key, left - 1)
    return true
  }
}

/**
 * Splits a file into rows we already have and rows we do not.
 * It counts instead of just looking up: two identical coffees on one day are both real,
 * and importing them again adds nothing.
 */
export function splitKnown<T extends ParsedRow>(accountId: string, incoming: readonly T[], known: readonly KnownRow[]) {
  const byRef = new Pool()
  const keyOnly = new Pool()
  const anyKey = new Pool()
  const refKey = (ref: string, amount: number) => `${ref}|${amount}`
  for (const row of known) {
    if (row.bankRef) byRef.add(refKey(row.bankRef, row.amount))
    else keyOnly.add(row.dedupeKey)
    anyKey.add(row.dedupeKey)
  }
  const fresh: (T & { dedupeKey: string })[] = []
  const already: T[] = []
  for (const row of incoming) {
    const key = dedupeKey(accountId, row)
    let isKnown: boolean
    if (row.bankRef) {
      // The reference decides. Without a match, the row may still have come from a file without references.
      isKnown = byRef.take(refKey(row.bankRef, row.amount))
      if (isKnown) anyKey.take(key)
      else if (keyOnly.take(key)) isKnown = anyKey.take(key)
    } else {
      isKnown = anyKey.take(key)
      if (isKnown) keyOnly.take(key)
    }
    if (isKnown) already.push(row)
    else fresh.push({ ...row, dedupeKey: key })
  }
  return { fresh, already }
}
