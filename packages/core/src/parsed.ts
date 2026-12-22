import type { PlainDate } from './dates.js'
import type { Rappen } from './money.js'

export interface ParsedRow {
  date: PlainDate
  amount: Rappen
  currency: string
  text: string
  /** The bank's own identifier for this booking, when the file has one. */
  bankRef: string | null
}

export interface ParsedStatement {
  iban: string | null
  rows: ParsedRow[]
  /** Pending rows, totals, and lines without a usable date or amount. */
  skipped: number
}

export type ParseProblem = 'unsafe-xml' | 'broken-xml' | 'not-camt053' | 'no-rows'

export class ParseError extends Error {
  constructor(readonly problem: ParseProblem) {
    super(problem)
    this.name = 'ParseError'
  }
}
