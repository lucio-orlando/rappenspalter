import { type CsvMapping, DATE_FORMATS, type DateFormat, DELIMITERS, type Delimiter, ENCODINGS, type Encoding, guessMapping, mapCsvRow, readCsv } from '@rappen/core'
import { useMemo, useState } from 'react'
import { dayShort, t } from '../../strings.ts'
import { Button, Field, Money, Select } from '../../ui/basics.tsx'

type Role = keyof typeof t.mapping.roles
const ROLES = Object.keys(t.mapping.roles) as Role[]
const SAMPLE = 5
const NONE = -1

const roleOf = (m: CsvMapping, column: number): Role => {
  if (m.dateColumn === column) return 'date'
  if (m.textColumns.includes(column)) return 'text'
  if (m.amount.mode === 'signed' && m.amount.column === column) return 'amount'
  if (m.amount.mode === 'separate' && m.amount.debitColumn === column) return 'debit'
  if (m.amount.mode === 'separate' && m.amount.creditColumn === column) return 'credit'
  if (m.currencyColumn === column) return 'currency'
  if (m.referenceColumn === column) return 'reference'
  return 'ignore'
}

/** Gives one column a new meaning and takes that meaning away from the column that had it. */
function withRole(m: CsvMapping, column: number, role: Role): CsvMapping {
  const next: CsvMapping = {
    ...m,
    dateColumn: m.dateColumn === column ? NONE : m.dateColumn,
    textColumns: m.textColumns.filter((c) => c !== column),
    currencyColumn: m.currencyColumn === column ? null : m.currencyColumn,
    referenceColumn: m.referenceColumn === column ? null : m.referenceColumn,
    amount:
      m.amount.mode === 'signed'
        ? { ...m.amount, column: m.amount.column === column ? NONE : m.amount.column }
        : { ...m.amount, debitColumn: m.amount.debitColumn === column ? NONE : m.amount.debitColumn, creditColumn: m.amount.creditColumn === column ? NONE : m.amount.creditColumn },
  }
  if (role === 'date') next.dateColumn = column
  if (role === 'text') next.textColumns = [...next.textColumns, column].sort((a, b) => a - b)
  if (role === 'currency') next.currencyColumn = column
  if (role === 'reference') next.referenceColumn = column
  if (role === 'amount') next.amount = { mode: 'signed', column, inverted: next.amount.mode === 'signed' && next.amount.inverted }
  if (role === 'debit' || role === 'credit') {
    const old = next.amount.mode === 'separate' ? next.amount : { mode: 'separate' as const, debitColumn: NONE, creditColumn: NONE }
    next.amount = { ...old, [role === 'debit' ? 'debitColumn' : 'creditColumn']: column }
  }
  return next
}

const missing = (m: CsvMapping) => {
  if (m.dateColumn === NONE) return t.mapping.missing.date
  if (m.textColumns.length === 0) return t.mapping.missing.text
  const { amount } = m
  if (amount.mode === 'signed' ? amount.column === NONE : amount.debitColumn === NONE || amount.creditColumn === NONE) return t.mapping.missing.amount
  return null
}

export function MappingEditor({ content, isCard, onUse }: { content: ArrayBuffer; isCard: boolean; onUse: (mapping: CsvMapping) => void }) {
  const decode = (encoding: Encoding) => new TextDecoder(encoding).decode(content)
  const [mapping, setMapping] = useState<CsvMapping>(() => {
    const encoding: Encoding = decode('utf-8').includes('\uFFFD') ? 'windows-1252' : 'utf-8'
    return guessMapping(decode(encoding), encoding, { isCard })
  })
  const text = useMemo(() => new TextDecoder(mapping.encoding).decode(content), [content, mapping.encoding])
  const rows = useMemo(() => readCsv(text, mapping.delimiter), [text, mapping.delimiter])
  const header = rows[mapping.headerRow] ?? []
  const body = rows.slice(mapping.headerRow + 1)
  const width = Math.max(header.length, ...body.slice(0, SAMPLE).map((r) => r.length))
  const columns = Array.from({ length: width }, (_, i) => i)
  const problem = missing(mapping)
  const mapped = useMemo(() => (problem ? [] : body.map((cells) => mapCsvRow(cells, mapping))), [body, mapping, problem])
  const good = mapped.flatMap((m) => (m.row ? [m.row] : []))
  const set = (patch: Partial<CsvMapping>) => setMapping({ ...mapping, ...patch })
  const roleSelect = (column: number) => (
    <Select aria-label={t.mapping.meaning(t.mapping.column(header[column] ?? '', column + 1))} value={roleOf(mapping, column)} onChange={(e) => setMapping(withRole(mapping, column, e.target.value as Role))} className={roleOf(mapping, column) === 'ignore' ? '!text-quiet' : 'font-semibold'}>
      {ROLES.map((role) => <option key={role} value={role}>{t.mapping.roles[role]}</option>)}
    </Select>
  )

  return (
    <div className="mt-4 animate-enter border-l-4 border-ochre-mark pl-4 md:pl-6">
      <h3 className="text-lead font-semibold tracking-tight">{t.mapping.title}</h3>
      <p className="text-quiet">{t.mapping.lead}</p>

      {/* The real rows of the file. A table when there is room, one block per column on a phone. */}
      <div className="mt-5 hidden md:block">
        <table className="w-full table-fixed text-left text-small">
          <thead>
            <tr>{columns.map((c) => <th key={c} scope="col" className="pr-3 pb-2 align-bottom font-medium"><span className="mb-1 block truncate text-quiet" title={header[c]}>{t.mapping.column(header[c] ?? '', c + 1)}</span>{roleSelect(c)}</th>)}</tr>
          </thead>
          <tbody>
            {body.slice(0, SAMPLE).map((cells, i) => (
              <tr key={i} className="border-t border-rule">
                {columns.map((c) => <td key={c} title={cells[c]} className={`truncate py-2 pr-3 ${roleOf(mapping, c) === 'ignore' ? 'text-quiet' : ''}`}>{cells[c]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-4 md:hidden">
        {columns.map((c) => (
          <li key={c}>
            <p className="mb-1 text-small font-medium text-quiet">{t.mapping.column(header[c] ?? '', c + 1)}</p>
            {roleSelect(c)}
            <p className="mt-1 truncate text-small text-quiet">{body.slice(0, 3).map((r) => r[c]).filter(Boolean).join(', ')}</p>
          </li>
        ))}
      </ul>

      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Field label={t.mapping.dateFormat}>{(id) => <Select id={id} value={mapping.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as DateFormat })}>{DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}</Select>}</Field>
        <Field label={t.mapping.delimiter}>{(id) => <Select id={id} value={mapping.delimiter} onChange={(e) => setMapping({ ...guessMapping(text, mapping.encoding, { isCard }), delimiter: e.target.value as Delimiter })}>{DELIMITERS.map((d) => <option key={d} value={d}>{t.mapping.delimiters[d]}</option>)}</Select>}</Field>
        <Field label={t.mapping.encoding}>{(id) => <Select id={id} value={mapping.encoding} onChange={(e) => set({ encoding: e.target.value as Encoding })}>{ENCODINGS.map((e) => <option key={e} value={e}>{t.mapping.encodings[e]}</option>)}</Select>}</Field>
        <Field label={t.mapping.headerRow}>{(id) => <Select id={id} value={mapping.headerRow} onChange={(e) => set({ headerRow: Number(e.target.value) })}>{rows.slice(0, 12).map((r, i) => <option key={i} value={i}>{`${i + 1}: ${r.filter(Boolean).join(', ').slice(0, 40)}`}</option>)}</Select>}</Field>
      </div>
      {mapping.amount.mode === 'signed' && (
        <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="size-5 accent-green" checked={mapping.amount.inverted} onChange={(e) => mapping.amount.mode === 'signed' && set({ amount: { ...mapping.amount, inverted: e.target.checked } })} />
          {t.mapping.inverted}
        </label>
      )}

      <div aria-live="polite" className="mt-6">
        <p className="font-semibold">{t.mapping.result}</p>
        {problem ? <p className="mt-1 text-ochre">{problem}</p> : good.length === 0 ? <p className="mt-1 text-ochre">{t.mapping.none}</p> : (
          <>
            <ul className="mt-2 max-w-xl border-t border-rule">
              {good.slice(0, 3).map((row, i) => (
                <li key={i} className="grid grid-cols-[4.500rem_1fr_auto] gap-x-3 border-b border-rule py-2 text-small ">
                  <span className="text-quiet">{dayShort(row.date)}</span><span className="truncate">{row.text}</span><Money amount={row.amount} exact className={row.amount > 0 ? 'text-green' : ''} />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-small text-quiet">{t.mapping.good(good.length, body.length)}</p>
          </>
        )}
      </div>
      <Button kind="primary" className="mt-5" disabled={problem !== null || good.length === 0} onClick={() => onUse(mapping)}>{t.mapping.use}</Button>
    </div>
  )
}
