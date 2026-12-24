import { monthOf, monthsUpTo, shiftMonth, type Month } from './dates.js'
import { counts, isSpending, isSpentPart, type CategoryInfo, type LedgerRow } from './ledger.js'
import { median } from './money.js'
import type { Interval, Series } from './recurring.js'

export interface MonthTotals {
  month: Month
  income: number
  /** All spending as positive numbers. */
  fixed: number
  flexible: number
  /** Not sorted yet, including card bills without details. */
  unsorted: number
  /** Published private totals of both people. */
  private: number
  /** Part of what is kept. Sales lower it, so it can be negative. */
  invested: number
  kept: number
}

/** Everything that went out in a month. */
export const spentIn = (m: Pick<MonthTotals, 'fixed' | 'flexible' | 'unsorted' | 'private'>): number => m.fixed + m.flexible + m.unsorted + m.private

export type ChangeReason =
  | { type: 'new-merchant'; merchantName: string; amount: number }
  | { type: 'merchant-more'; merchantName: string; amount: number }
  | { type: 'merchant-less'; merchantName: string; amount: number }
  | { type: 'merchant-gone'; merchantName: string; amount: number }
  | { type: 'more-often'; count: number; usualCount: number }
  | { type: 'less-often'; count: number; usualCount: number }
  /** A yearly, half-yearly, or quarterly bill that happened to land in this month. */
  | { type: 'irregular-bill'; merchantName: string; amount: number; interval: Interval }
  | { type: 'refund'; merchantName: string; amount: number }

export interface CategoryChange {
  categoryId: string
  actual: number
  usual: number
  /** Positive means more spending than usual. */
  difference: number
  reason: ChangeReason
}

export function monthTotals(
  rows: readonly LedgerRow[],
  categories: readonly CategoryInfo[],
  month: Month,
  privateTotal: number,
): MonthTotals {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const totals = { income: 0, fixed: 0, flexible: 0, unsorted: 0, invested: 0 }
  for (const row of rows) {
    if (!counts(row) || monthOf(row.date) !== month) continue
    for (const split of row.splits) {
      const kind = byId.get(split.categoryId ?? '')?.kind
      if (isSpentPart(split, byId)) totals[kind === 'FIXED' ? 'fixed' : kind === 'FLEXIBLE' ? 'flexible' : 'unsorted'] -= split.amount
      else if (kind === 'INVESTED') totals.invested -= split.amount
      else totals.income += split.amount
    }
  }
  return {
    month,
    ...totals,
    private: privateTotal,
    kept: totals.income - totals.fixed - totals.flexible - totals.unsorted - privateTotal,
  }
}

const USUAL_MONTHS = 6
const WORTH_MENTIONING = 4000

export function whatChanged(
  rows: readonly LedgerRow[],
  categories: readonly CategoryInfo[],
  month: Month,
  firstMonth: Month,
  series: readonly Pick<Series, 'merchantName' | 'interval' | 'payments'>[] = [],
  limit = 4,
): CategoryChange[] {
  const before = monthsUpTo(shiftMonth(month, -1), USUAL_MONTHS).filter((m) => m >= firstMonth)
  if (before.length < 3) return []
  interface Cell {
    total: number
    count: number
    merchants: Map<string, number>
    refund: { merchantName: string; amount: number } | null
  }
  const cells = new Map<string, Cell>()
  const cell = (categoryId: string, m: Month): Cell => {
    const key = `${categoryId}|${m}`
    let found = cells.get(key)
    if (!found) cells.set(key, (found = { total: 0, count: 0, merchants: new Map(), refund: null }))
    return found
  }
  for (const row of rows) {
    if (!counts(row)) continue
    for (const split of row.splits) {
      if (!split.categoryId) continue
      const target = cell(split.categoryId, monthOf(row.date))
      target.total -= split.amount
      target.count += split.amount < 0 ? 1 : 0
      target.merchants.set(row.merchantName, (target.merchants.get(row.merchantName) ?? 0) - split.amount)
      if (split.amount > 0 && split.amount > (target.refund?.amount ?? 0)) {
        target.refund = { merchantName: row.merchantName, amount: split.amount }
      }
    }
  }
  const changes: CategoryChange[] = []
  for (const category of categories) {
    if (!isSpending(category)) continue
    const now = cell(category.id, month)
    const past = before.map((m) => cell(category.id, m))
    const usual = median(past.map((p) => p.total))
    const difference = now.total - usual
    if (Math.abs(difference) < WORTH_MENTIONING) continue

    const names = new Set([...now.merchants.keys(), ...past.flatMap((p) => [...p.merchants.keys()])])
    const byMerchant = [...names]
      .map((merchantName) => ({
        merchantName,
        now: now.merchants.get(merchantName) ?? 0,
        usual: median(past.map((p) => p.merchants.get(merchantName) ?? 0)),
        seen: past.some((p) => p.merchants.has(merchantName)),
      }))
      .map((m) => ({ ...m, difference: m.now - m.usual }))
    const top = byMerchant
      .filter((m) => Math.sign(m.difference) === Math.sign(difference))
      .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference) || a.merchantName.localeCompare(b.merchantName))[0]
    const usualCount = median(past.map((p) => p.count))

    const irregular = series.find(
      (s) => s.interval !== 'monthly' && s.merchantName === top?.merchantName && s.payments.some((p) => monthOf(p.date) === month),
    )

    let reason: ChangeReason
    if (difference > 0 && irregular && top) {
      reason = { type: 'irregular-bill', merchantName: top.merchantName, amount: top.now, interval: irregular.interval }
    } else if (difference < 0 && now.refund && now.refund.amount * 2 >= -difference) reason = { type: 'refund', ...now.refund }
    else if (top && Math.abs(top.difference) * 10 >= Math.abs(difference) * 6) {
      const type = difference > 0 ? (top.seen ? 'merchant-more' : 'new-merchant') : top.now === 0 ? 'merchant-gone' : 'merchant-less'
      reason = { type, merchantName: top.merchantName, amount: type === 'new-merchant' ? top.now : Math.abs(top.difference) }
    } else reason = { type: difference > 0 ? 'more-often' : 'less-often', count: now.count, usualCount }
    changes.push({ categoryId: category.id, actual: now.total, usual, difference, reason })
  }
  return changes.sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference)).slice(0, limit)
}

/** Kept this month against the median of up to six months before it. */
export function comparedToUsual(history: readonly MonthTotals[], month: Month): number | null {
  const before = history.filter((m) => m.month < month).slice(-USUAL_MONTHS)
  const current = history.find((m) => m.month === month)
  if (!current || before.length < 3) return null
  return current.kept - median(before.map((m) => m.kept))
}
