import { type Month, monthOf, type PlainDate } from './dates.js'
import type { Visibility } from './dto.js'
import { type CategoryInfo, counts, isSpentPart, type LedgerRow } from './ledger.js'

/** From `from` on, `userId` carries `permille` of what is shared, and the other person the rest. */
export interface ShareRuleInfo {
  from: PlainDate
  userId: string
  permille: number
}

/** Whether a row is one of those between the two: seen by both, paid from an own account, since they share. Null while they do not. */
export const isBetween = ({ visibility, ownerId, date }: { visibility: Visibility; ownerId: string | null; date: PlainDate }, since: PlainDate | null): boolean =>
  visibility === 'SHARED' && ownerId !== null && since !== null && date >= since

/** Whether a part of such a row is shared: spending, unless it was only for the one who paid. What the row says wins over its category. */
export const countsBetween = (
  part: { categoryId: string | null; amount: number },
  paidFor: LedgerRow['paidFor'],
  categories: ReadonlyMap<string, { kind: CategoryInfo['kind']; eachOwn: boolean }>,
): boolean => isSpentPart(part, categories) && paidFor !== 'OWNER' && !(paidFor === null && categories.get(part.categoryId ?? '')?.eachOwn)

/** Halves go away from zero, so that both see the same number with the other sign. */
const rounded = (permille: number) => Math.sign(permille) * Math.round(Math.abs(permille) / 1000)

/** Who paid what of the shared spending on the own accounts, and what is still owed. */
export function sharedCosts({ rows, categories, ownerOf, people, rules, settlements }: {
  /** Shared rows only, every split in a main category. */
  rows: readonly LedgerRow[]
  categories: readonly (CategoryInfo & { eachOwn: boolean })[]
  ownerOf: ReadonlyMap<string, string | null>
  people: readonly [string, string]
  rules: readonly ShareRuleInfo[]
  settlements: readonly { fromUserId: string; amount: number }[]
}): { /** Positive: the second person owes the first. */ balance: number; /** What it is made of, without what was paid back. */ owed: { shared: number; only: number }; months: { month: Month; paid: [number, number]; joint: number }[] } {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const latestFirst = [...rules].sort((a, b) => b.from.localeCompare(a.from))
  const months = new Map<Month, { month: Month; paid: [number, number]; joint: number }>()
  /** Rappen times permille, so that nothing is rounded on the way. */
  let [owed, only] = [0, 0]
  for (const row of rows) {
    const rule = latestFirst.find((r) => r.from <= row.date)
    if (!counts(row) || !rule) continue
    const owner = ownerOf.get(row.accountId) ?? null
    for (const part of row.splits) {
      const { amount } = part
      // The joint account is paid by both, whatever it was for.
      if (owner === null ? !isSpentPart(part, byId) : !countsBetween(part, row.paidFor, byId)) continue
      const key = monthOf(row.date)
      const month = months.get(key) ?? { month: key, paid: [0, 0], joint: 0 }
      months.set(key, month)
      if (owner === null) {
        month.joint -= amount
        continue
      }
      const payer = owner === people[0] ? 0 : 1
      month.paid[payer] -= amount
      const other = people[1 - payer]!
      const share = row.paidFor === 'PARTNER' ? 1000 : rule.userId === other ? rule.permille : 1000 - rule.permille
      const due = (payer === 0 ? -amount : amount) * share
      owed += due
      if (row.paidFor === 'PARTNER') only += due
    }
  }
  const settled = settlements.reduce((sum, s) => sum + (s.fromUserId === people[1] ? s.amount : -s.amount), 0)
  // One of the two is what the other leaves over, so that they always add up.
  return { balance: rounded(owed) - settled, owed: { shared: rounded(owed) - rounded(only), only: rounded(only) }, months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)) }
}
