import { type CategoryKey, mainOf } from './categories.js'
import { cardPayment } from './recognise/card-payment.js'

export type SplitSource = 'MANUAL' | 'RULE_RANGE' | 'RULE' | 'SHOP' | 'NONE'

export interface CategoryRule {
  id: string
  merchantId: string
  categoryId: string
  minAmount: number | null
  maxAmount: number | null
  /** It leads to income. What goes out can never be that, also with somebody who pays in at other times. */
  isIncome: boolean
  /** Sortable; the newest rule wins between equals. */
  createdAt: string
}

export interface CategoryChoice {
  categoryId: string | null
  source: SplitSource
  ruleId: string | null
}

const hasRange = (rule: CategoryRule) => rule.minAmount !== null || rule.maxAmount !== null

const ruleMatches = (rule: Pick<CategoryRule, 'merchantId' | 'minAmount' | 'maxAmount' | 'isIncome'>, merchantId: string | null, amount: number): boolean =>
  rule.merchantId === merchantId &&
  (!rule.isIncome || amount > 0) &&
  (rule.minAmount === null || Math.abs(amount) >= rule.minAmount) &&
  (rule.maxAmount === null || Math.abs(amount) <= rule.maxAmount)

/** The category, or the one it belongs to when a household has hidden the part. Nothing when that is gone too. */
export const offeredId = (key: CategoryKey | null, categoryIds: ReadonlyMap<string, string>): string | undefined =>
  key ? (categoryIds.get(key) ?? categoryIds.get(mainOf(key))) : undefined

/** Own rule for shop and amount, own rule for shop (for money in first the one that leads to income), catalogue, review. Manual choices never get here. */
export function chooseCategory(
  row: { merchantId: string | null; amount: number; shopCategory: CategoryKey | null },
  rules: readonly CategoryRule[],
  categoryIds: ReadonlyMap<string, string>,
): CategoryChoice {
  const rule = rules
    .filter((r) => ruleMatches(r, row.merchantId, row.amount))
    .sort((a, b) => Number(hasRange(b)) - Number(hasRange(a)) || Number(b.isIncome) - Number(a.isIncome) || b.createdAt.localeCompare(a.createdAt))[0]
  if (rule) return { categoryId: rule.categoryId, source: hasRange(rule) ? 'RULE_RANGE' : 'RULE', ruleId: rule.id }
  const categoryId = offeredId(row.shopCategory, categoryIds)
  if (categoryId) return { categoryId, source: 'SHOP', ruleId: null }
  return { categoryId: null, source: 'NONE', ruleId: null }
}

/** Where the app itself puts a row, for a new one and when old ones are sorted again. Paying the card is neither income nor spending. */
export const placeOf = (
  row: { text: string; onCard: boolean } & Parameters<typeof chooseCategory>[0],
  rules: readonly CategoryRule[],
  categoryIds: ReadonlyMap<string, string>,
): CategoryChoice => (cardPayment(row) ? { categoryId: null, source: 'NONE', ruleId: null } : chooseCategory(row, rules, categoryIds))

export const splitsBalance = (amount: number, splits: readonly { amount: number }[]): boolean =>
  splits.length > 0 && splits.every((s) => Number.isSafeInteger(s.amount)) && splits.reduce((n, s) => n + s.amount, 0) === amount
