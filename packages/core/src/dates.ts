/** Plain calendar dates. No time zones and no clock: whoever needs "today" passes it in. */
export type PlainDate = string // YYYY-MM-DD
export type Month = string // YYYY-MM

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

export const daysInMonth = (year: number, month: number) =>
  month === 2 ? ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31

export const makeDate = (year: number, month: number, day: number): PlainDate => `${pad(year, 4)}-${pad(month)}-${pad(day)}`

const parts = (date: PlainDate): [number, number, number] => [
  Number(date.slice(0, 4)),
  Number(date.slice(5, 7)),
  Number(date.slice(8, 10)),
]

/** A year outside of this is a typing error or a broken file, and one such row would stretch every overview. */
const isPlausibleYear = (value: string) => value >= '1970' && value < '2100'

export function isPlainDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isPlausibleYear(value)) return false
  const [y, m, d] = parts(value)
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

export const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && isPlausibleYear(value)

export const isYear = (value: string) => /^\d{4}$/.test(value) && isPlausibleYear(value)

/** Days since 1970-01-01, from the calendar alone. */
export function dayNumber(date: PlainDate): number {
  const [y, m, d] = parts(date)
  const year = m <= 2 ? y - 1 : y
  const era = Math.floor(year / 400)
  const yearOfEra = year - era * 400
  const dayOfYear = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear
  return era * 146097 + dayOfEra - 719468
}

export function fromDayNumber(days: number): PlainDate {
  const z = days + 719468
  const era = Math.floor(z / 146097)
  const dayOfEra = z - era * 146097
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  )
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100))
  const shifted = Math.floor((5 * dayOfYear + 2) / 153)
  const day = dayOfYear - Math.floor((153 * shifted + 2) / 5) + 1
  const month = shifted < 10 ? shifted + 3 : shifted - 9
  return makeDate(yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day)
}

export const addDays = (date: PlainDate, days: number): PlainDate => fromDayNumber(dayNumber(date) + days)
export const daysBetween = (from: PlainDate, to: PlainDate): number => dayNumber(to) - dayNumber(from)
/** 0 is Monday. */
export const weekday = (date: PlainDate): number => (((dayNumber(date) + 3) % 7) + 7) % 7

export const monthOf = (date: PlainDate): Month => date.slice(0, 7)
const monthIndex = (month: Month) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1
export const shiftMonth = (month: Month, by: number): Month => {
  const index = monthIndex(month) + by
  return `${pad(Math.floor(index / 12), 4)}-${pad((((index % 12) + 12) % 12) + 1)}`
}
export const monthsBetween = (from: Month, to: Month): number => monthIndex(to) - monthIndex(from)
export const firstDay = (month: Month): PlainDate => `${month}-01`
export const lastDay = (month: Month): PlainDate =>
  `${month}-${pad(daysInMonth(Number(month.slice(0, 4)), Number(month.slice(5, 7))))}`

/** 31 March minus one month is 28 February, never 3 March. */
export function addMonths(date: PlainDate, by: number): PlainDate {
  const target = shiftMonth(monthOf(date), by)
  const last = lastDay(target)
  const wanted = `${target}-${date.slice(8, 10)}`
  return wanted > last ? last : wanted
}

/** The `count` months that end with `last`, oldest first. */
export const monthsUpTo = (last: Month, count: number): Month[] =>
  Array.from({ length: count }, (_, i) => shiftMonth(last, i - count + 1))

export const lastCompleteMonth = (today: PlainDate): Month => shiftMonth(monthOf(today), -1)

export const DATE_FORMATS = ['DD.MM.YYYY', 'YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD.MM.YY', 'YYYYMMDD'] as const
export type DateFormat = (typeof DATE_FORMATS)[number]

export function parseDate(input: string, format: DateFormat): PlainDate | null {
  const text = input.trim()
  const patterns: Record<DateFormat, RegExp> = {
    'DD.MM.YYYY': /^(?<d>\d{1,2})\.(?<m>\d{1,2})\.(?<y>\d{4})(?:\D|$)/,
    'YYYY-MM-DD': /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})(?:\D|$)/,
    'DD/MM/YYYY': /^(?<d>\d{1,2})\/(?<m>\d{1,2})\/(?<y>\d{4})(?:\D|$)/,
    'MM/DD/YYYY': /^(?<m>\d{1,2})\/(?<d>\d{1,2})\/(?<y>\d{4})(?:\D|$)/,
    'DD.MM.YY': /^(?<d>\d{1,2})\.(?<m>\d{1,2})\.(?<y>\d{2})(?:\D|$)/,
    YYYYMMDD: /^(?<y>\d{4})(?<m>\d{2})(?<d>\d{2})(?:\D|$)/,
  }
  const groups = patterns[format].exec(text)?.groups
  if (!groups) return null
  const year = Number(groups['y']) + (format === 'DD.MM.YY' ? 2000 : 0)
  const date = makeDate(year, Number(groups['m']), Number(groups['d']))
  return isPlainDate(date) ? date : null
}
