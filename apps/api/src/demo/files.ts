import type { ParsedRow } from '@rappen/core'

const xml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const plain = (rappen: number) => `${Math.trunc(Math.abs(rappen) / 100)}.${String(Math.abs(rappen) % 100).padStart(2, '0')}`
const grouped = (rappen: number) => plain(rappen).replace(/\B(?=(\d{3})+\.)/g, "'")
const quoted = (text: string) => `"${text.replaceAll('"', '""')}"`
const swiss = (date: string) => date.split('-').reverse().join('.')

export function toCamt053(iban: string, rows: readonly ParsedRow[], pending = false): Buffer {
  const entry = (row: ParsedRow, status: 'BOOK' | 'PDNG') => `
      <Ntry>
        <Amt Ccy="${row.currency}">${plain(row.amount)}</Amt>
        <CdtDbtInd>${row.amount < 0 ? 'DBIT' : 'CRDT'}</CdtDbtInd>
        <Sts><Cd>${status}</Cd></Sts>
        <BookgDt><Dt>${row.date}</Dt></BookgDt>
        <ValDt><Dt>${row.date}</Dt></ValDt>${row.bankRef ? `\n        <AcctSvcrRef>${row.bankRef}</AcctSvcrRef>` : ''}
        <AddtlNtryInf>${xml(row.text)}</AddtlNtryInf>
      </Ntry>`
  const last = rows.at(-1)
  // A real export also carries reservations that are not booked yet. The import must skip them.
  const reserved = pending && last ? entry({ ...last, amount: -5990, text: 'RESERVATION TANKSTELLE', bankRef: null }, 'PDNG') : ''
  return Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08">
  <BkToCstmrStmt>
    <GrpHdr><MsgId>DEMO-${rows[0]?.date ?? ''}</MsgId><CreDtTm>${last?.date ?? '2026-01-01'}T18:00:00</CreDtTm></GrpHdr>
    <Stmt>
      <Id>DEMO</Id>
      <Acct><Id><IBAN>${iban}</IBAN></Id><Ccy>CHF</Ccy></Acct>${rows.map((r) => entry(r, 'BOOK')).join('')}${reserved}
    </Stmt>
  </BkToCstmrStmt>
</Document>
`)
}

/** Layout one: a bank with a preamble, separate columns, Swiss dates, and an old encoding. */
export function toBankCsv(name: string, rows: readonly ParsedRow[]): Buffer {
  const lines = [
    `Kontoauszug;${name}`,
    `Währung;CHF`,
    '',
    'Buchungsdatum;Buchungstext;Belastung;Gutschrift;Valuta',
    ...rows.map((r) => [swiss(r.date), quoted(r.text), r.amount < 0 ? grouped(r.amount) : '', r.amount > 0 ? grouped(r.amount) : '', swiss(r.date)].join(';')),
    ';Total Umsätze;;;',
  ]
  return Buffer.from(lines.join('\r\n') + '\r\n', 'latin1')
}

/** Layout two: a card company with ISO dates and one column where purchases are positive. */
export function toCardCsv(rows: readonly ParsedRow[]): Buffer {
  const lines = [
    'Transaction date,Description,Amount,Currency,Card',
    ...rows.map((r) => [r.date, quoted(r.text), `${r.amount > 0 ? '-' : ''}${plain(r.amount)}`, r.currency, 'XXXX XXXX XXXX 4417'].join(',')),
  ]
  return Buffer.from(lines.join('\n') + '\n')
}
