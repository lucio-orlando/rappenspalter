import { addDays, daysBetween, type PlainDate } from './dates.js'

export const TRANSFER_WINDOW_DAYS = 5

export interface TransferRow {
  id: string
  accountId: string
  date: PlainDate
  amount: number
  currency: string
  /** A known shop is never the other side of a transfer. */
  isShop: boolean
  /** Somebody gave it a category by hand. That is never overruled, only asked about. */
  isDecided: boolean
}

export interface TransferMatches {
  /** Exactly one possible partner on both sides. */
  links: { outId: string; inId: string }[]
  /** Several possible partners, or somebody decided otherwise before: a person says. */
  unclear: { id: string; candidateIds: string[] }[]
}

export function matchTransfers(rows: readonly TransferRow[]): TransferMatches {
  const usable = rows.filter((r) => !r.isShop && r.amount !== 0)
  const incoming = Map.groupBy(usable.filter((r) => r.amount > 0), (r) => `${r.amount}|${r.currency}`)
  const decided = new Set(usable.filter((r) => r.isDecided).map((r) => r.id))
  const candidates = new Map<string, string[]>()
  const add = (from: string, to: string) => {
    const known = candidates.get(from)
    if (known) known.push(to)
    else candidates.set(from, [to])
  }
  for (const out of usable) {
    if (out.amount > 0) continue
    for (const into of incoming.get(`${-out.amount}|${out.currency}`) ?? []) {
      if (into.accountId === out.accountId) continue
      if (Math.abs(daysBetween(out.date, into.date)) > TRANSFER_WINDOW_DAYS) continue
      add(out.id, into.id)
      add(into.id, out.id)
    }
  }
  const links: TransferMatches['links'] = []
  const unclear: TransferMatches['unclear'] = []
  for (const out of usable) {
    if (out.amount > 0) continue
    const options = candidates.get(out.id)
    if (!options) continue
    const isSure = options.length === 1 && candidates.get(options[0]!)!.length === 1 && !decided.has(out.id) && !decided.has(options[0]!)
    if (isSure) links.push({ outId: out.id, inId: options[0]! })
    else unclear.push({ id: out.id, candidateIds: options })
  }
  return { links, unclear }
}

export interface CardCoverage {
  accountId: string
  /** Days with a purchase, in any order. */
  purchases: readonly PlainDate[]
}

/**
 * A card bill pays for purchases of the weeks before it. When any of those purchases were
 * imported, the bill must not count as spending again. The window is generous on purpose:
 * counting a purchase twice is the worse mistake.
 */
export function cardForBill(bill: { date: PlainDate }, cards: readonly CardCoverage[]): string | null {
  const from = addDays(bill.date, -62)
  const to = addDays(bill.date, -3)
  let best: { accountId: string; last: PlainDate } | null = null
  for (const { accountId, purchases } of cards) {
    for (const last of purchases) {
      if (last < from || last > to) continue
      // With several cards, take the one used most recently: any link beats counting twice.
      if (!best || last > best.last || (last === best.last && accountId < best.accountId)) best = { accountId, last }
    }
  }
  return best?.accountId ?? null
}
