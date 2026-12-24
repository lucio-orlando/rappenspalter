import { type CategoryKey, mainOf } from './categories.js'
import { SALARY } from './shops.js'

export type SplitSource = 'MANUAL' | 'RULE_RANGE' | 'RULE' | 'SHOP' | 'NONE'

export interface CategoryRule {
  id: string
  merchantId: string
  categoryId: string
  minAmount: number | null
  maxAmount: number | null
  /** Sortable; the newest rule wins between equals. */
  createdAt: string
}

export interface CategoryChoice {
  categoryId: string | null
  source: SplitSource
  ruleId: string | null
}

const hasRange = (rule: CategoryRule) => rule.minAmount !== null || rule.maxAmount !== null

export const ruleMatches = (rule: CategoryRule, merchantId: string | null, amount: number): boolean =>
  rule.merchantId === merchantId &&
  (rule.minAmount === null || Math.abs(amount) >= rule.minAmount) &&
  (rule.maxAmount === null || Math.abs(amount) <= rule.maxAmount)

/** The category, or the one it belongs to when a household has hidden the part. Nothing when that is gone too. */
export const offeredId = (key: CategoryKey | null, categoryIds: ReadonlyMap<string, string>): string | undefined =>
  key ? (categoryIds.get(key) ?? categoryIds.get(mainOf(key))) : undefined

/** Own rule for shop and amount, own rule for shop, catalogue, review. Manual choices never get here. */
export function chooseCategory(
  row: { merchantId: string | null; amount: number; text: string; shopCategory: CategoryKey | null },
  rules: readonly CategoryRule[],
  categoryIds: ReadonlyMap<string, string>,
): CategoryChoice {
  const rule = rules
    .filter((r) => ruleMatches(r, row.merchantId, row.amount))
    .sort((a, b) => Number(hasRange(b)) - Number(hasRange(a)) || b.createdAt.localeCompare(a.createdAt))[0]
  if (rule) return { categoryId: rule.categoryId, source: hasRange(rule) ? 'RULE_RANGE' : 'RULE', ruleId: rule.id }
  const key: CategoryKey | null = row.amount > 0 && SALARY.test(row.text.toUpperCase()) ? 'income.salary' : row.shopCategory
  const categoryId = offeredId(key, categoryIds)
  if (categoryId) return { categoryId, source: 'SHOP', ruleId: null }
  return { categoryId: null, source: 'NONE', ruleId: null }
}

export const splitsBalance = (amount: number, splits: readonly { amount: number }[]): boolean =>
  splits.length > 0 && splits.every((s) => Number.isSafeInteger(s.amount)) && splits.reduce((n, s) => n + s.amount, 0) === amount
