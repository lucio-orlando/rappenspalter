import { XMLParser, XMLValidator } from 'fast-xml-parser'
import { isPlainDate } from './dates.js'
import { parseDecimal, sum } from './money.js'
import { ParseError, type ParsedRow, type ParsedStatement } from './parsed.js'

type Node = Record<string, unknown>

const REPEATED = new Set(['Stmt', 'Ntry', 'NtryDtls', 'TxDtls', 'Ustrd', 'Strd'])

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  // Also decodes letters written as numbers, such as &#228;
  htmlEntities: true,
  isArray: (name) => REPEATED.has(name),
})

const child = (node: unknown, ...path: string[]): unknown => {
  let current = node
  for (const name of path) {
    if (typeof current !== 'object' || current === null) return undefined
    current = (current as Node)[name]
  }
  return current
}
const list = (node: unknown): unknown[] => (Array.isArray(node) ? node : node === undefined || node === '' ? [] : [node])
const text = (node: unknown): string => {
  if (typeof node === 'string') return node
  const inner = child(node, '#text')
  return typeof inner === 'string' ? inner : ''
}

const signed = (node: unknown, direction: string): number | null => {
  const value = parseDecimal(text(node))
  if (value === null) return null
  return direction === 'DBIT' ? -value : value
}

/** The other side's name and the message, whichever the bank filled in. */
function describe(details: unknown, entry: unknown, isDebit: boolean): string {
  const party = child(details, 'RltdPties', isDebit ? 'Cdtr' : 'Dbtr')
  const name = text(child(party, 'Nm')) || text(child(party, 'Pty', 'Nm'))
  const message = list(child(details, 'RmtInf', 'Ustrd')).map(text).filter(Boolean).join(' ')
  const extra = text(child(details, 'AddtlTxInf')) || text(child(entry, 'AddtlNtryInf'))
  const found = [name, message].filter(Boolean).join(' ')
  return (found || extra || 'Booking without text').replace(/\s+/g, ' ')
}

/** The parser refuses more than the check before it: names that belong to the language, and nesting without end. */
function parsed(xml: string): unknown {
  try {
    return parser.parse(xml)
  } catch {
    throw new ParseError('broken-xml')
  }
}

export function parseCamt053(xml: string): ParsedStatement[] {
  // No bank statement needs a DTD. Refusing it closes external entities and entity bombs for good.
  if (/<!(DOCTYPE|ENTITY)/i.test(xml)) throw new ParseError('unsafe-xml')
  if (XMLValidator.validate(xml) !== true) throw new ParseError('broken-xml')
  const statements = list(child(parsed(xml), 'Document', 'BkToCstmrStmt', 'Stmt'))
  if (statements.length === 0) throw new ParseError('not-camt053')

  return statements.map((statement) => {
    const rows: ParsedRow[] = []
    let skipped = 0
    for (const entry of list(child(statement, 'Ntry'))) {
      const status = text(child(entry, 'Sts')) || text(child(entry, 'Sts', 'Cd'))
      const date = (text(child(entry, 'BookgDt', 'Dt')) || text(child(entry, 'BookgDt', 'DtTm'))).slice(0, 10)
      const direction = text(child(entry, 'CdtDbtInd'))
      const amount = signed(child(entry, 'Amt'), direction)
      if (status !== 'BOOK' || !isPlainDate(date) || amount === null || amount === 0) {
        skipped++
        continue
      }
      const currency = text(child(entry, 'Amt', '@Ccy')) || 'CHF'
      const entryRef = text(child(entry, 'AcctSvcrRef')) || text(child(entry, 'NtryRef'))
      const details = list(child(entry, 'NtryDtls')).flatMap((d) => list(child(d, 'TxDtls')))

      // One booking can bundle several payments. Unbundle only when the parts add up exactly.
      if (details.length > 1) {
        const parts = details.map((detail) => ({
          detail,
          amount: signed(child(detail, 'Amt') ?? child(detail, 'AmtDtls', 'TxAmt', 'Amt'), text(child(detail, 'CdtDbtInd')) || direction),
        }))
        if (parts.every((p) => p.amount) && sum(parts.map((p) => p.amount!)) === amount) {
          parts.forEach((part, index) => {
            const ref = text(child(part.detail, 'Refs', 'AcctSvcrRef')) || (entryRef && `${entryRef}/${index + 1}`)
            rows.push({
              date,
              amount: part.amount!,
              currency,
              text: describe(part.detail, entry, part.amount! < 0),
              bankRef: ref || null,
            })
          })
          continue
        }
      }
      rows.push({ date, amount, currency, text: describe(details[0], entry, amount < 0), bankRef: entryRef || null })
    }
    return { iban: text(child(statement, 'Acct', 'Id', 'IBAN')).replace(/\s/g, '') || null, rows, skipped }
  })
}
