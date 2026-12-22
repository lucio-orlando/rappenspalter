import { monthsUpTo, shiftMonth, type Month, type PlainDate, addMonths } from './dates.js'
import { counts, spendByCategory, type CategoryInfo, type LedgerRow } from './ledger.js'
import { median, sum } from './money.js'
import type { Verdict } from './ratings.js'
import type { Series } from './recurring.js'
import { monthOf } from './dates.js'

export const DECLINED_FOR_MONTHS = 6
export const SMALL_PURCHASE = 3000

export type Suggestion = { key: string; yearly: number; categoryId: string } & (
  | { type: 'unloved-subscription'; merchantName: string; perPayment: number; interval: Series['interval'] }
  | { type: 'price-increase'; merchantName: string; from: number; to: number; date: PlainDate }
  | { type: 'category-up'; categoryName: string; actual: number; usual: number; month: Month }
  | { type: 'small-purchases'; merchantName: string; perMonth: number; average: number; monthly: number }
)

export interface SuggestionInput {
  rows: readonly LedgerRow[]
  categories: readonly CategoryInfo[]
  series: readonly Series[]
  /** Subscriptions where the latest answer of both people was "no". */
  unlovedMerchantIds: ReadonlySet<string>
  merchantVerdicts: ReadonlyMap<string, Verdict>
  categoryVerdicts: ReadonlyMap<string, Verdict>
  declined: readonly { key: string; on: PlainDate }[]
  /** Categories with a running experiment. */
  busyCategoryIds: ReadonlySet<string>
  firstMonth: Month
  lastCompleteMonth: Month
  today: PlainDate
}

export function suggest(input: SuggestionInput): Suggestion[] {
  const { rows, categories, series, lastCompleteMonth: month } = input
  const byId = new Map(categories.map((c) => [c.id, c]))
  const all: Suggestion[] = []

  for (const s of series) {
    if (!s.categoryId || s.possiblyEnded) continue
    const isSubscription = byId.get(s.categoryId)?.key === 'subscriptions'
    if (isSubscription && input.unlovedMerchantIds.has(s.merchantId)) {
      all.push({
        key: `unloved:${s.merchantId}`,
        type: 'unloved-subscription',
        yearly: s.yearlyCost,
        categoryId: s.categoryId,
        merchantName: s.merchantName,
        perPayment: s.typicalAmount,
        interval: s.interval,
      })
    } else if (s.priceIncrease && s.priceIncrease.date >= addMonths(input.today, -12)) {
      all.push({
        key: `price:${s.merchantId}:${s.priceIncrease.to}`,
        type: 'price-increase',
        yearly: s.priceIncrease.yearly,
        categoryId: s.categoryId,
        merchantName: s.merchantName,
        from: s.priceIncrease.from,
        to: s.priceIncrease.to,
        date: s.priceIncrease.date,
      })
    }
  }

  const spend = spendByCategory(rows)
  for (const category of categories) {
    if (category.kind !== 'FLEXIBLE' || input.categoryVerdicts.get(category.id) === 'keep') continue
    const months = monthsUpTo(shiftMonth(month, -1), 6).filter((m) => m >= input.firstMonth)
    if (months.length < 3) continue
    const actual = spend.get(category.id)?.get(month) ?? 0
    const usual = median(months.map((m) => spend.get(category.id)?.get(m) ?? 0))
    // Below 50 francs a jump is noise. From zero there is no "usual" to compare with.
    if (usual <= 0 || actual * 100 <= usual * 120 || actual - usual < 5000) continue
    all.push({
      key: `category:${category.id}`,
      type: 'category-up',
      yearly: (actual - usual) * 12,
      categoryId: category.id,
      categoryName: category.name,
      actual,
      usual,
      month,
    })
  }

  const recent = monthsUpTo(month, 3)
  const byMerchant = new Map<string, LedgerRow[]>()
  for (const row of rows) {
    if (!counts(row) || row.amount >= 0 || !row.merchantId || !recent.includes(monthOf(row.date))) continue
    byMerchant.set(row.merchantId, [...(byMerchant.get(row.merchantId) ?? []), row])
  }
  for (const [merchantId, purchases] of byMerchant) {
    const total = -sum(purchases.map((p) => p.amount))
    const average = Math.round(total / purchases.length)
    const category = byId.get(purchases.at(-1)!.splits[0]?.categoryId ?? '')
    if (category?.kind !== 'FLEXIBLE' || purchases.length < 9 || average > SMALL_PURCHASE) continue
    if (input.merchantVerdicts.get(merchantId) !== 'cut' || input.categoryVerdicts.get(category.id) === 'keep') continue
    all.push({
      key: `small:${merchantId}`,
      type: 'small-purchases',
      yearly: total * 4,
      categoryId: category.id,
      merchantName: purchases[0]!.merchantName,
      perMonth: Math.round(purchases.length / 3),
      average,
      monthly: Math.round(total / 3),
    })
  }

  const isDeclined = (key: string) =>
    input.declined.some((d) => d.key === key && input.today < addMonths(d.on, DECLINED_FOR_MONTHS))
  return all
    .filter((s) => !isDeclined(s.key) && !input.busyCategoryIds.has(s.categoryId))
    .sort((a, b) => b.yearly - a.yearly || a.key.localeCompare(b.key))
    .slice(0, 3)
}
