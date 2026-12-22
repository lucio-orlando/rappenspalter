import { addDays, addMonths, daysBetween, monthOf, type Month, type PlainDate } from './dates.js'
import { counts, type LedgerRow } from './ledger.js'
import { median } from './money.js'

export type Interval = 'monthly' | 'quarterly' | 'half-yearly' | 'yearly'

export const INTERVALS: Record<Interval, { min: number; max: number; payments: number; months: number }> = {
  monthly: { min: 27, max: 34, payments: 3, months: 1 },
  quarterly: { min: 85, max: 97, payments: 2, months: 3 },
  'half-yearly': { min: 175, max: 190, payments: 2, months: 6 },
  yearly: { min: 350, max: 380, payments: 2, months: 12 },
}
export const LATE_AFTER_DAYS = 7

export interface Series {
  merchantId: string
  merchantName: string
  interval: Interval
  amountKind: 'fixed' | 'variable'
  /** Positive Rappen: the latest amount when fixed, the median when variable. */
  typicalAmount: number
  yearlyCost: number
  categoryId: string | null
  payments: { id: string; date: PlainDate; amount: number }[]
  lastDate: PlainDate
  nextDate: PlainDate
  priceIncrease: { from: number; to: number; date: PlainDate; yearly: number } | null
  possiblyEnded: boolean
}

type Payment = Series['payments'][number]

/** a and b differ by at most `percent`, measured against the first. Integer arithmetic only. */
const within = (base: number, other: number, percent: number) => Math.abs(other - base) * 100 <= base * percent

function fitInterval(payments: readonly Payment[]): Interval | null {
  if (payments.length < 2) return null
  const gaps = payments.slice(1).map((p, i) => daysBetween(payments[i]!.date, p.date))
  for (const [name, rule] of Object.entries(INTERVALS) as [Interval, (typeof INTERVALS)[Interval]][]) {
    if (payments.length >= rule.payments && gaps.every((g) => g >= rule.min && g <= rule.max)) return name
  }
  return null
}

/** Steady with the odd step in price is fixed. Wobbling around is variable. Anything wilder is no series. */
function amountKind(amounts: readonly number[]): 'fixed' | 'variable' | null {
  const steps = amounts.slice(1).filter((a, i) => !within(amounts[i]!, a, 2)).length
  const allowed = amounts.length >= 3 ? Math.max(1, Math.floor(amounts.length / 6)) : 0
  const middle = median(amounts)
  if (!amounts.every((a) => within(middle, a, 35))) return null
  return steps <= allowed ? 'fixed' : 'variable'
}

/** One shop can carry two series, such as a monthly and a yearly bill. Group similar amounts. */
function clusters(payments: readonly Payment[]): Payment[][] {
  const groups: Payment[][] = []
  for (const payment of [...payments].sort((a, b) => a.amount - b.amount)) {
    const group = groups.at(-1)
    if (group && within(group.at(-1)!.amount, payment.amount, 15)) group.push(payment)
    else groups.push([payment])
  }
  return groups.map((g) => g.sort((a, b) => a.date.localeCompare(b.date)))
}

export function detectSeries(rows: readonly LedgerRow[], dataThrough: ReadonlyMap<string, PlainDate>): Series[] {
  const byMerchant = new Map<string, LedgerRow[]>()
  for (const row of rows) {
    if (!counts(row) || row.amount >= 0 || !row.merchantId || row.isMissingCard) continue
    byMerchant.set(row.merchantId, [...(byMerchant.get(row.merchantId) ?? []), row])
  }
  const found: Series[] = []
  for (const [merchantId, merchantRows] of byMerchant) {
    const sorted = [...merchantRows].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    const all = sorted.map((r) => ({ id: r.id, date: r.date, amount: -r.amount }))
    const attempts = [all, ...clusters(all)]
    const used = new Set<string>()
    for (const payments of attempts) {
      if (payments.some((p) => used.has(p.id))) continue
      const interval = fitInterval(payments)
      const amounts = payments.map((p) => p.amount)
      const kind = interval && amountKind(amounts)
      if (!interval || !kind) continue
      payments.forEach((p) => used.add(p.id))
      const last = payments.at(-1)!
      const lastRow = sorted.find((r) => r.id === last.id)!
      const typicalAmount = kind === 'fixed' ? last.amount : median(amounts)
      const perYear = 12 / INTERVALS[interval].months
      let priceIncrease: Series['priceIncrease'] = null
      if (kind === 'fixed') {
        for (let i = payments.length - 1; i > 0 && !priceIncrease; i--) {
          const [from, to] = [payments[i - 1]!.amount, payments[i]!.amount]
          if (to > from && !within(from, to, 2)) {
            priceIncrease = { from, to, date: payments[i]!.date, yearly: (to - from) * perYear }
          }
        }
      }
      const nextDate = addMonths(last.date, INTERVALS[interval].months)
      const through = dataThrough.get(lastRow.accountId) ?? last.date
      found.push({
        merchantId,
        merchantName: lastRow.merchantName,
        interval,
        amountKind: kind,
        typicalAmount,
        yearlyCost: typicalAmount * perYear,
        categoryId: lastRow.splits[0]?.categoryId ?? null,
        payments,
        lastDate: last.date,
        nextDate,
        priceIncrease,
        possiblyEnded: through > addDays(nextDate, LATE_AFTER_DAYS),
      })
    }
  }
  return found.sort((a, b) => b.yearlyCost - a.yearlyCost || a.merchantName.localeCompare(b.merchantName))
}

/** When this series will be paid in the given months. */
export function upcoming(series: Pick<Series, 'interval' | 'nextDate' | 'typicalAmount'>, months: readonly Month[]) {
  const last = months.at(-1)
  const result: { date: PlainDate; month: Month; amount: number }[] = []
  if (!last) return result
  for (let i = 0; ; i++) {
    const date = addMonths(series.nextDate, i * INTERVALS[series.interval].months)
    const month = monthOf(date)
    if (month > last) return result
    if (months.includes(month)) result.push({ date, month, amount: series.typicalAmount })
  }
}
