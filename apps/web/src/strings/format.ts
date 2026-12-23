import { formatMoney } from '@rappen/core'

/** What is the same in every language: Swiss amounts, and how dates are put together. */

/** Amounts and dates never break across lines. */
export const whole = (text: string) => text.replaceAll(' ', '\u00a0')
export const chf = (amount: number) => whole(formatMoney(amount))
export const chfExact = (amount: number) => whole(formatMoney(amount, { rappen: true }))
export const abs = (amount: number) => chf(Math.abs(amount))
export const bare = (amount: number) => whole(formatMoney(amount, { bare: true }))
/** For text fields: 1234.50 without separators. */
export const plainAmount = (amount: number) => `${amount < 0 ? '-' : ''}${Math.trunc(Math.abs(amount) / 100)}.${String(Math.abs(amount) % 100).padStart(2, '0')}`

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
export const listWith = (and: string) => (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${items.at(-1)}`)
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

interface Calendar {
  /** As they are written in the middle of a sentence. */
  months: readonly string[]
  short: readonly string[]
  day?: (day: number, month: string) => string
  /** With the short month, where it is put together in another way. */
  dayShort?: (day: number, month: string) => string
  /** Between a month and its year. */
  ofYear?: string
}

export function dates({ months, short, day: join = (n, month) => `${n} ${month}`, dayShort: joinShort = join, ofYear = ' ' }: Calendar) {
  const at = (date: string) => Number(date.slice(5, 7)) - 1
  const monthName = (month: string) => months[at(month)]!
  const monthShort = (month: string) => short[at(month)]!
  const monthYear = (month: string) => `${monthName(month)}${ofYear}${month.slice(0, 4)}`
  const day = (date: string) => whole(join(Number(date.slice(8)), monthName(date)))
  return {
    monthName, monthShort, monthYear, day,
    /** November 2026, or just 2026. */
    periodName: (period: string) => (period.length === 4 ? period : monthYear(period)),
    dayYear: (date: string) => whole(`${day(date)}${ofYear}${date.slice(0, 4)}`),
    dayShort: (date: string) => whole(joinShort(Number(date.slice(8)), monthShort(date))),
  }
}
export type Dates = ReturnType<typeof dates>

/** The first day of a span that ends on `to`, without what the last day says anyway: "2 to 19 July 2026". */
export const firstOf = (from: string, to: string, { day, dayYear }: Dates) =>
  from.slice(0, 7) === to.slice(0, 7) ? day(from).split('\u00a0')[0]! : from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)
