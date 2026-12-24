import { DATE_FORMATS, parseDate, type DateFormat } from './dates.js'
import { parseAmount, sum } from './money.js'
import type { ParsedRow, ParsedStatement } from './parsed.js'

export const DELIMITERS = [';', ',', '\t', '|'] as const
export type Delimiter = (typeof DELIMITERS)[number]
export const ENCODINGS = ['utf-8', 'windows-1252'] as const
export type Encoding = (typeof ENCODINGS)[number]

export interface CsvMapping {
  delimiter: Delimiter
  encoding: Encoding
  dateFormat: DateFormat
  /** Row index of the column names. Everything above it is ignored. */
  headerRow: number
  dateColumn: number
  /** The shop or person comes first. The others are details. */
  textColumns: number[]
  amount:
    | { mode: 'signed'; column: number; /** Card exports often show purchases as positive. */ inverted: boolean }
    | { mode: 'separate'; debitColumn: number; creditColumn: number }
  currencyColumn: number | null
  referenceColumn: number | null
}

/**
 * A small, strict-enough CSV reader: quotes, doubled quotes, line breaks inside quotes.
 * A quote opens a cell only when another one closes it right before the next cell. Otherwise it is
 * an ordinary character, so that one stray quote cannot swallow the rest of the file.
 */
export function readCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let openedAt = -1
  const source = text.replace(/^\uFEFF/, '')
  const endsCell = (at: number) => {
    while (source[at] === ' ') at++
    return at >= source.length || source[at] === delimiter || source[at] === '\n' || source[at] === '\r'
  }
  const endRow = () => {
    row.push(cell)
    cell = ''
    if (row.length > 1 || row[0]!.trim() !== '') rows.push(row)
    row = []
  }
  for (let i = 0; i < source.length || openedAt >= 0; i++) {
    const char = source[i]
    if (openedAt >= 0) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"'
        i++
      } else if (char === '"' && endsCell(i + 1)) openedAt = -1
      else if (char === '"' || char === undefined) {
        i = openedAt
        openedAt = -1
        cell = '"'
      } else cell += char
    } else if (char === '"' && cell.trim() === '') {
      openedAt = i
      cell = ''
    } else if (char === delimiter) {
      row.push(cell)
      cell = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++
      endRow()
    } else cell += char
  }
  if (cell !== '' || row.length > 0) endRow()
  return rows.map((cells) => cells.map((c) => c.trim()))
}

export function guessDelimiter(text: string): Delimiter {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 25)
  let best: Delimiter = ';'
  let bestScore = -1
  for (const delimiter of DELIMITERS) {
    const counts = lines.map((line) => line.split(delimiter).length - 1).filter((n) => n > 0)
    if (counts.length === 0) continue
    const common = [...counts].sort((a, b) => a - b)[Math.floor(counts.length / 2)]!
    const score = counts.filter((n) => n === common).length * 10 + common
    if (score > bestScore) {
      bestScore = score
      best = delimiter
    }
  }
  return best
}

const HEADERS = {
  date: /^(datum|date|buchungsdatum|booking date|transaktionsdatum|kaufdatum|einkaufsdatum|transaction date)/i,
  /** Dates too, but not the one people know a booking by. */
  otherDate: /^(valuta|value date|abschlussdatum)/i,
  /** Says who got the money, where another column may only say how it was paid. */
  name: /(merchant|h[äa]ndler|empf[äa]nger|payee)/i,
  text: /(text|beschreibung|description|details|merchant|h[äa]ndler|buchungstext|mitteilung|empf[äa]nger|zahlungsempf|notiz|payee)/i,
  amount: /^(betrag|amount|umsatz|summe|betrag chf|amount chf|einzelbetrag)/i,
  debit: /(belastung|lastschrift|debit|soll|ausgang)/i,
  credit: /(gutschrift|credit|haben|eingang)/i,
  /** Not the original currency of a card purchase abroad: the amount next to it is in francs. */
  currency: /^(?!.*orig).*(w[äa]hrung|currency|whg|ccy)/i,
  reference: /(referenz|reference|transaktions-?nr|transaktions-?id|transaction id|auftragsnummer|^ref)/i,
}

/** A first proposal, so that most people only have to look and confirm. */
export function guessMapping(text: string, encoding: Encoding, options: { isCard?: boolean } = {}): CsvMapping {
  const delimiter = guessDelimiter(text)
  const rows = readCsv(text, delimiter)
  const width = Math.max(0, ...rows.map((r) => r.length))
  let headerRow = rows.findIndex((r) => r.some((c) => HEADERS.date.test(c) || HEADERS.otherDate.test(c)) && r.filter((c) => c !== '').length >= 3)
  if (headerRow < 0) headerRow = Math.max(0, rows.findIndex((r) => r.length === width))
  const header = rows[headerRow] ?? []
  const body = rows.slice(headerRow + 1, headerRow + 40)
  const find = (pattern: RegExp, not: number[] = []) => header.findIndex((c, i) => pattern.test(c) && !not.includes(i))

  let dateColumn = find(HEADERS.date)
  if (dateColumn < 0) dateColumn = find(HEADERS.otherDate)
  let dateFormat: DateFormat = 'DD.MM.YYYY'
  const fits = (column: number, format: DateFormat) => body.filter((r) => parseDate(r[column] ?? '', format)).length
  let bestFit = 0
  const candidates = dateColumn >= 0 ? [dateColumn] : header.map((_, i) => i)
  for (const column of candidates) {
    for (const format of DATE_FORMATS) {
      const fit = fits(column, format)
      if (fit > bestFit) {
        bestFit = fit
        dateFormat = format
        dateColumn = column
      }
    }
  }
  const debitColumn = find(HEADERS.debit)
  const creditColumn = find(HEADERS.credit, [debitColumn])
  const amountColumn = find(HEADERS.amount)
  const currencyColumn = find(HEADERS.currency)
  const referenceColumn = find(HEADERS.reference)
  const taken = [dateColumn, debitColumn, creditColumn, amountColumn, currencyColumn, referenceColumn]
  const textColumns = header.flatMap((c, i) => (HEADERS.text.test(c) && !taken.includes(i) ? [i] : [])).slice(0, 3)
  textColumns.sort((a, b) => Number(HEADERS.name.test(header[b]!)) - Number(HEADERS.name.test(header[a]!)) || a - b)
  if (textColumns.length === 0) {
    const longest = header
      .map((_, i) => ({ i, length: body.reduce((n, r) => n + (r[i]?.length ?? 0), 0) }))
      .filter(({ i }) => !taken.includes(i))
      .sort((a, b) => b.length - a.length)[0]
    if (longest) textColumns.push(longest.i)
  }

  let amount: CsvMapping['amount']
  if (debitColumn >= 0 && creditColumn >= 0) amount = { mode: 'separate', debitColumn, creditColumn }
  else {
    const column = amountColumn >= 0 ? amountColumn : Math.max(0, width - 1)
    const values = body.map((r) => parseAmount(r[column] ?? '')).filter((n) => n !== null)
    const positive = values.filter((n) => n > 0).length
    amount = { mode: 'signed', column, inverted: Boolean(options.isCard) && positive > values.length / 2 }
  }
  return {
    delimiter,
    encoding,
    dateFormat,
    headerRow,
    dateColumn: Math.max(0, dateColumn),
    textColumns,
    amount,
    currencyColumn: currencyColumn >= 0 ? currencyColumn : null,
    referenceColumn: referenceColumn >= 0 ? referenceColumn : null,
  }
}

export interface MappedCsvRow {
  cells: string[]
  row: ParsedRow | null
  problem: 'date' | 'amount' | 'text' | null
}

/**
 * Some banks write what went out with a minus, some without. Where a column has both, the rarer sign is a reversal.
 * It takes the whole column to know.
 */
export function usualSigns(rows: readonly string[][], { amount }: CsvMapping): { debit: 1 | -1; credit: 1 | -1 } {
  const signOf = (column: number) => (sum(rows.map((cells) => Math.sign(parseAmount(cells[column] ?? '') ?? 0))) < 0 ? -1 : 1)
  return amount.mode === 'signed' ? { debit: 1, credit: 1 } : { debit: signOf(amount.debitColumn), credit: signOf(amount.creditColumn) }
}

export function mapCsvRow(cells: string[], mapping: CsvMapping, signs: ReturnType<typeof usualSigns>, defaultCurrency = 'CHF'): MappedCsvRow {
  const fail = (problem: 'date' | 'amount' | 'text'): MappedCsvRow => ({ cells, row: null, problem })
  const date = parseDate(cells[mapping.dateColumn] ?? '', mapping.dateFormat)
  if (!date) return fail('date')
  let amount: number | null
  if (mapping.amount.mode === 'signed') {
    amount = parseAmount(cells[mapping.amount.column] ?? '')
    if (amount !== null && mapping.amount.inverted && amount !== 0) amount = -amount
  } else {
    const debit = parseAmount(cells[mapping.amount.debitColumn] ?? '')
    const credit = parseAmount(cells[mapping.amount.creditColumn] ?? '')
    amount = debit === null && credit === null ? null : (credit ?? 0) * signs.credit - (debit ?? 0) * signs.debit
  }
  if (amount === null || amount === 0) return fail('amount')
  const text = mapping.textColumns
    .map((c) => cells[c] ?? '')
    .filter((c) => c !== '')
    // Some banks put several parts into one cell, separated the same way. The name is looked for in the first ones.
    .join('; ')
    .replace(/\s*;[\s;]*/g, '; ')
    .replace(/\s+/g, ' ')
    .replace(/^; |; $/g, '')
  if (text === '') return fail('text')
  const currency = mapping.currencyColumn === null ? '' : (cells[mapping.currencyColumn] ?? '').toUpperCase()
  const reference = mapping.referenceColumn === null ? '' : (cells[mapping.referenceColumn] ?? '')
  return {
    cells,
    problem: null,
    row: { date, amount, currency: /^[A-Z]{3}$/.test(currency) ? currency : defaultCurrency, text, bankRef: reference || null },
  }
}

export function parseCsv(text: string, mapping: CsvMapping, defaultCurrency = 'CHF'): ParsedStatement {
  const rows = readCsv(text, mapping.delimiter).slice(mapping.headerRow + 1)
  const signs = usualSigns(rows, mapping)
  const mapped = rows.map((cells) => mapCsvRow(cells, mapping, signs, defaultCurrency))
  return {
    iban: null,
    rows: mapped.flatMap((m) => (m.row ? [m.row] : [])),
    skipped: mapped.filter((m) => !m.row).length,
  }
}
