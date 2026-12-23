import type { ForecastDto, PlanInput } from './dto.js'
import { type Month, monthsUpTo, shiftMonth } from './dates.js'
import { median, sum } from './money.js'

export interface ForecastInput {
  /** The first month to predict. */
  from: Month
  /** Net per payment. With 13 payments, the last one comes in December. */
  salaries: readonly { amount: number; payments: 12 | 13 }[]
  otherIncome: number
  /** A usual month without the bills below, positive. */
  spending: number
  /** Irregular bills, positive. */
  bills: readonly { month: Month; amount: number }[]
  /** What is there at the start. */
  balance: number
}

export interface Forecast {
  months: { month: Month; income: number; spending: number; kept: number; balance: number }[]
  income: number
  spending: number
  kept: number
  end: number
}

/** Twelve months, as if nothing changed. No interest and no prices that rise: those would be guesses. */
export function forecast(input: ForecastInput): Forecast {
  let balance = input.balance
  const months = monthsUpTo(shiftMonth(input.from, 11), 12).map((month) => {
    const times = (payments: number) => (payments === 13 && month.endsWith('-12') ? 2 : 1)
    const income = sum(input.salaries.map((s) => s.amount * times(s.payments))) + input.otherIncome
    const spending = input.spending + sum(input.bills.filter((b) => b.month === month).map((b) => b.amount))
    balance += income - spending
    return { month, income, spending, kept: income - spending, balance }
  })
  return { months, income: sum(months.map((m) => m.income)), spending: sum(months.map((m) => m.spending)), kept: sum(months.map((m) => m.kept)), end: balance }
}

/** The forecast from what two people entered, and from the imports where they entered nothing. Null without an income or a usual month. */
export function predict(data: ForecastDto, plan: PlanInput = data): Forecast | null {
  // Either what was entered or what the imports say, never a mix that counts a salary twice.
  const typed = plan.otherIncome !== null || plan.people.some((p) => p.salary !== null)
  const income = typed ? { salaries: plan.people.flatMap((p) => (p.salary === null ? [] : [{ amount: p.salary, payments: p.payments }])), otherIncome: plan.otherIncome ?? 0 }
    : data.usual.income === null ? null : { salaries: [], otherIncome: data.usual.income }
  const spending = plan.spending ?? data.usual.spending
  return income && spending !== null ? forecast({ from: data.from, ...income, spending, bills: data.bills, balance: plan.balance ?? 0 }) : null
}

/** How many months are enough to know what is usual, and still like today. */
export const USUAL_MONTHS = 6

/** The middle of the last months, oldest first. A holiday or a new sofa does not change it. */
export const usualMonth = (amounts: readonly number[]): number | null => (amounts.length ? median(amounts.slice(-USUAL_MONTHS)) : null)
