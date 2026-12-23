import type { Month } from './dates.js'
import { median, sum } from './money.js'

export interface SimulationBase {
  /** The last 12 complete months, oldest first. */
  months: {
    month: Month
    /** Net income per source, such as one person's salary. */
    income: Record<string, number>
    /** Spending per category, positive. */
    categories: Record<string, number>
    /** Spending per recurring bill, positive. Already contained in its category. */
    bills: Record<string, number>
  }[]
  /** Which category a bill belongs to, and how often it was paid per month. */
  bills: Record<string, { categoryId: string; payments: Record<Month, number> }>
}

export type ScenarioChange =
  /** `amount` is the new net amount in a normal month. A 13th salary moves in proportion. */
  | { type: 'net-income'; sourceId: string; amount: number }
  /** `amount` per payment. Zero removes the bill. */
  | { type: 'replace-bill'; billId: string; amount: number }
  | { type: 'scale-category'; categoryId: string; percent: number }
  /** Negative amounts are costs, positive ones income. */
  | { type: 'add-monthly'; label: string; amount: number }
  | { type: 'add-once'; label: string; amount: number; monthIndex: number }

export interface SimulationResult {
  months: { month: Month; net: number; balance: number }[]
  typicalMonth: number
  worstMonth: { month: Month; net: number }
  yearlyTotal: number
  lowestBalance: { month: Month; balance: number }
}

export const typicalIncome = (base: SimulationBase, sourceId: string): number =>
  median(base.months.map((m) => own(m.income, sourceId) ?? 0).filter((n) => n !== 0))

/** Ids come from saved scenarios. An id such as "constructor" must not find what every object has. */
const own = <T>(record: Record<string, T>, key: string): T | undefined => (Object.hasOwn(record, key) ? record[key] : undefined)

/** Multiply and divide integers, rounding half away from zero. */
const scale = (amount: number, by: number, of: number) =>
  of === 0 ? 0 : Math.sign(amount) * Math.sign(by) * Math.floor((Math.abs(amount) * Math.abs(by) * 2 + of) / (2 * of))

export function simulate(base: SimulationBase, changes: readonly ScenarioChange[], startBalance: number): SimulationResult {
  let balance = startBalance
  const months = base.months.map(({ month, income, categories, bills }, index) => {
    const incomes = { ...income }
    const spending = { ...categories }
    for (const change of changes) {
      if (change.type === 'net-income') {
        const typical = typicalIncome(base, change.sourceId)
        if (typical > 0) incomes[change.sourceId] = scale(own(income, change.sourceId) ?? 0, change.amount, typical)
      } else if (change.type === 'replace-bill') {
        const bill = own(base.bills, change.billId)
        if (!bill) continue
        const difference = change.amount * (bill.payments[month] ?? 0) - (own(bills, change.billId) ?? 0)
        spending[bill.categoryId] = (spending[bill.categoryId] ?? 0) + difference
      }
    }
    // Scaling comes after replacing, so "20% less" also applies to a bill that got cheaper.
    for (const change of changes) {
      if (change.type !== 'scale-category') continue
      spending[change.categoryId] = scale(own(spending, change.categoryId) ?? 0, change.percent, 100)
    }
    let net = sum(Object.values(incomes)) - sum(Object.values(spending))
    for (const change of changes) {
      if (change.type === 'add-monthly') net += change.amount
      if (change.type === 'add-once' && change.monthIndex === index) net += change.amount
    }
    balance += net
    return { month, net, balance }
  })
  const first = months[0] ?? { month: '', net: 0, balance: startBalance }
  const worst = months.reduce((a, b) => (b.net < a.net ? b : a), first)
  const lowest = months.reduce((a, b) => (b.balance < a.balance ? b : a), first)
  return {
    months,
    typicalMonth: median(months.map((m) => m.net)),
    worstMonth: { month: worst.month, net: worst.net },
    yearlyTotal: sum(months.map((m) => m.net)),
    lowestBalance: { month: lowest.month, balance: lowest.balance },
  }
}
