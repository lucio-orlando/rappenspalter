/** All money is an integer number of Rappen. Expenses are negative. */
export type Rappen = number

const THIN_APOSTROPHE = '’'

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, THIN_APOSTROPHE)

export interface FormatOptions {
  /** Show Rappen. Lists do, overviews do not. */
  rappen?: boolean
  /** Put + in front of positive amounts. */
  plus?: boolean
  /** Leave out the currency code. */
  bare?: boolean
  currency?: string
}

export function formatMoney(amount: Rappen, options: FormatOptions = {}): string {
  const { rappen = false, plus = false, bare = false, currency = 'CHF' } = options
  const absolute = Math.abs(amount)
  let text: string
  let isZero: boolean
  if (rappen) {
    text = `${group(String(Math.trunc(absolute / 100)))}.${String(absolute % 100).padStart(2, '0')}`
    isZero = absolute === 0
  } else {
    const francs = Math.trunc((absolute + 50) / 100)
    text = group(String(francs))
    isZero = francs === 0
  }
  const sign = isZero ? '' : amount < 0 ? '−' : plus ? '+' : ''
  return bare ? `${sign}${text}` : `${currency} ${sign}${text}`
}

/**
 * Reads an amount as people and banks write it, without ever going through a float:
 * 1'234.50, 1’234,50, 1.234,50, -12.5, 12.50-, CHF 5
 */
export const parseAmount = (input: string): Rappen | null => inRange(readAmount(input))
/** What stands in a field for an amount. Null while it is empty. */
export type Typed = Rappen | null | 'unreadable' | 'too-large'
export const readTyped = (input: string): Typed => (input.trim() ? (readAmount(input) ?? 'unreadable') : null)

function readAmount(input: string): Rappen | 'too-large' | null {
  let text = input.replace(/[\s\u00a0\u202f'’`´]/g, '').replace(/^(CHF|EUR|USD|GBP)|(CHF|EUR|USD|GBP)$/gi, '')
  if (text === '') return null
  // Five francs flat: 5.- or 5.--
  text = text.replace(/[.,][-−–—]{1,2}$/, '')
  let negative = false
  if (/^[-−–]/.test(text)) {
    negative = true
    text = text.slice(1)
  } else if (/[-−–]$/.test(text)) {
    negative = true
    text = text.slice(0, -1)
  } else if (text.startsWith('+')) {
    text = text.slice(1)
  }
  const lastDot = text.lastIndexOf('.')
  const lastComma = text.lastIndexOf(',')
  const decimalAt = Math.max(lastDot, lastComma)
  let whole = text
  let fraction = ''
  if (decimalAt >= 0) {
    const tail = text.slice(decimalAt + 1)
    const separator = text[decimalAt]
    const sameSeparatorCount = text.split(separator!).length - 1
    // 1,234 and 1.234.567 are thousands, 12,5 and 1.234,50 are decimals.
    const looksLikeThousands = tail.length === 3 && (sameSeparatorCount > 1 || Math.min(lastDot, lastComma) < 0)
    if (looksLikeThousands) {
      whole = text.replace(/[.,]/g, '')
    } else {
      whole = text.slice(0, decimalAt).replace(/[.,]/g, '')
      fraction = tail
    }
  }
  if (!/^\d*$/.test(whole) || !/^\d*$/.test(fraction) || whole + fraction === '') return null
  return toRappen(whole, fraction, negative)
}

/** An amount in XML: digits, at most one point, never a thousands separator. 12.500 is twelve francs fifty. */
export function parseDecimal(input: string): Rappen | null {
  const match = /^([+-]?)(\d{0,12})(?:\.(\d{0,20}))?$/.exec(input.trim())
  if (!match || !(match[2] || match[3])) return null
  return inRange(toRappen(match[2]!, match[3] ?? '', match[1] === '-'))
}

/** No field and no bank file takes more, and it still fits into the database. */
export const LARGEST_AMOUNT = 2_000_000_000
const inRange = (amount: Rappen | 'too-large' | null) => (amount === 'too-large' ? null : amount)

function toRappen(whole: string, fraction: string, negative: boolean): Rappen | 'too-large' | null {
  if (/[1-9]/.test(fraction.slice(2))) return null
  const value = Number(whole || '0') * 100 + Number(fraction.slice(0, 2).padEnd(2, '0'))
  if (value > LARGEST_AMOUNT) return 'too-large'
  return negative && value !== 0 ? -value : value
}

export const sum = (values: Iterable<number>): number => {
  let total = 0
  for (const value of values) total += value
  return total
}

/** Median of integers, itself an integer. */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) return sorted[middle]!
  return Math.round((sorted[middle - 1]! + sorted[middle]!) / 2)
}
