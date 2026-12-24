import { cleanMerchant, type CsvMapping, DATE_FORMATS, type DateFormat, DELIMITERS, type Delimiter, ENCODINGS, type Encoding, guessMapping, mapCsvRow, parseAmount, parseDate, readCsv, usualSigns } from '@rappen/core'
import { type ReactNode, useMemo, useState } from 'react'
import { dayYear, t } from '../../strings.ts'
import { Button, Choice, Field, Money, Select } from '../../ui/basics.tsx'

const m = t.mapping
const NONE = -1
const SHOWN = 5
/** Enough rows to know what a column holds. */
const LOOKED_AT = 60

const missing = ({ dateColumn, textColumns, amount }: CsvMapping) => {
  if (dateColumn === NONE) return m.missing.date
  if (textColumns.length === 0) return m.missing.text
  if (amount.mode === 'signed' ? amount.column === NONE : amount.debitColumn === NONE || amount.creditColumn === NONE) return m.missing.amount
  return null
}

const isDate = (cell: string) => DATE_FORMATS.some((format) => parseDate(cell, format) !== null)
const isTime = (cell: string) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(cell)
const isAmount = (cell: string) => parseAmount(cell) !== null

/** What the columns hold, so that each question only offers answers that make sense. */
function describeColumns(header: string[], body: string[][]) {
  const rows = body.slice(0, LOOKED_AT)
  const width = Math.max(header.length, ...rows.map((r) => r.length))
  return Array.from({ length: width }, (_, index) => {
    const cells = rows.map((r) => r[index] ?? '').filter((c) => c !== '')
    const holds = cells.length === 0 ? 'nothing' : cells.some(isDate) ? 'date' : cells.every(isAmount) ? 'amount' : cells.every(isTime) ? 'time' : 'text'
    const example = cells[0] ?? ''
    const name = m.column(header[index] ?? '', index + 1)
    return { index, name, holds, label: m.example(name, example.length > 28 ? `${example.slice(0, 27)}…` : example), isNamed: Boolean(header[index]) }
  })
}
type Column = ReturnType<typeof describeColumns>[number]

/** Shows the bookings as they were understood. Questions only come up when that is not right. */
export function MappingEditor({ content, isCard, onUse }: { content: ArrayBuffer; isCard: boolean; onUse: (mapping: CsvMapping) => void }) {
  const [mapping, setMapping] = useState<CsvMapping>(() => {
    const decode = (encoding: Encoding) => new TextDecoder(encoding).decode(content)
    const encoding: Encoding = decode('utf-8').includes('\uFFFD') ? 'windows-1252' : 'utf-8'
    return guessMapping(decode(encoding), encoding, { isCard })
  })
  const text = useMemo(() => new TextDecoder(mapping.encoding).decode(content), [content, mapping.encoding])
  const rows = useMemo(() => readCsv(text, mapping.delimiter), [text, mapping.delimiter])
  const body = useMemo(() => rows.slice(mapping.headerRow + 1), [rows, mapping.headerRow])
  const problem = missing(mapping)
  const good = useMemo(() => {
    if (problem) return []
    const signs = usualSigns(body, mapping)
    return body.flatMap((cells) => mapCsvRow(cells, mapping, signs).row ?? [])
  }, [body, mapping, problem])
  const isReadable = good.length > 0
  // Hardly any account only receives money. A card file often lists its purchases without a minus.
  const [isAnswered, setAnswered] = useState(isCard)
  const asksPurchases = !isAnswered && good.length >= 3 && good.filter((row) => row.amount > 0).length >= good.length * 0.8
  const turnAround = () => setMapping((old) => ({ ...old, amount: old.amount.mode === 'signed' ? { ...old.amount, inverted: !old.amount.inverted } : { ...old.amount, debitColumn: old.amount.creditColumn, creditColumn: old.amount.debitColumn } }))
  const [open, setOpen] = useState(!isReadable)

  return (
    <div className="mt-6 max-w-2xl animate-enter">
      <h3 className="text-title font-semibold tracking-tight">{open && !isReadable ? m.titleOpen : m.title}</h3>
      <p className="mt-1 text-quiet">{open && !isReadable ? m.leadOpen : m.lead}</p>

      <div aria-live="polite" className="mt-6">
        {!isReadable ? <p className="border-l-4 border-ochre-mark pl-4 text-ochre">{problem ?? m.none}</p> : (
          <>
            <ul className="border-t border-rule">
              {good.slice(0, SHOWN).map((row, i) => (
                <li key={i} className="flex items-baseline justify-between gap-6 border-b border-rule py-3">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">{cleanMerchant(row.text).name}</p>
                    <p className="text-small text-quiet">{dayYear(row.date)}</p>
                    <p className="line-clamp-1 text-small break-words text-quiet">{row.text}</p>
                  </div>
                  <p className="shrink-0 text-right">
                    <Money amount={row.amount} exact className={row.amount > 0 ? 'block text-green' : 'block'} />
                    <span className="text-small text-quiet">{row.amount > 0 ? m.received : m.paid}</span>
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-small text-quiet">{m.good(good.length, body.length)}</p>
          </>
        )}
      </div>

      {asksPurchases && (
        <div role="group" aria-label={m.purchases} className="mt-6 border-l-4 border-ochre-mark pl-4 md:pl-6">
          <p className="text-lead font-semibold tracking-tight">{m.purchases}</p>
          <p className="text-quiet">{m.purchasesLead}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button onClick={() => { turnAround(); setAnswered(true) }}>{m.purchasesYes}</Button>
            <Button onClick={() => setAnswered(true)}>{m.purchasesNo}</Button>
          </div>
        </div>
      )}

      {open && <Questions mapping={mapping} rows={rows} body={body} onChange={setMapping} onDelimiter={(delimiter) => setMapping({ ...guessMapping(text, mapping.encoding, { isCard }), delimiter })} />}

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Button kind="primary" disabled={!isReadable || asksPurchases} onClick={() => onUse(mapping)}>{open ? m.useOpen : m.use}</Button>
        {!open && <Button kind="quiet" onClick={() => setOpen(true)}>{m.fix}</Button>}
      </div>
    </div>
  )
}

function Questions({ mapping, rows, body, onChange, onDelimiter }: { mapping: CsvMapping; rows: string[][]; body: string[][]; onChange: (mapping: CsvMapping) => void; onDelimiter: (delimiter: Delimiter) => void }) {
  const columns = useMemo(() => describeColumns(rows[mapping.headerRow] ?? [], body), [rows, body, mapping.headerRow])
  const set = (patch: Partial<CsvMapping>) => onChange({ ...mapping, ...patch })
  const { amount, textColumns } = mapping
  const [name = NONE, ...details] = textColumns
  // The currency and the bank reference have their own place, and a time says nothing about a booking.
  const hasPlace = [mapping.currencyColumn, mapping.referenceColumn]
  const texts = columns.filter((c) => textColumns.includes(c.index) || (c.holds === 'text' && !hasPlace.includes(c.index)))
  // In a file without any income, that column is empty.
  const amounts = columns.filter((c) => c.holds === 'amount' || (c.holds === 'nothing' && c.isNamed))
  const ordered = (list: number[]) => [...list].sort((a, b) => a - b)
  const pick = (label: string, value: number, from: Column[], onPick: (column: number) => void, hint?: string) => (
    <Field label={label} hint={hint}>{(id, note) => <ColumnSelect id={id} note={note} value={value} from={from} columns={columns} onPick={onPick} />}</Field>
  )
  return (
    <div className="mt-10 grid animate-enter grid-cols-1 gap-8 border-t border-ink pt-8">
      {pick(m.date, mapping.dateColumn, columns.filter((c) => c.holds === 'date'), (dateColumn) => set({ dateColumn }), m.dateHint)}
      {pick(m.name, name, texts, (next) => set({ textColumns: [next, ...details.filter((c) => c !== next)] }), m.nameHint)}
      {texts.length > 1 && (
        <Group title={m.details} hint={m.detailsHint}>
          {texts.filter((c) => c.index !== name).map((c) => (
            <Check key={c.index} checked={details.includes(c.index)} onChange={(on) => set({ textColumns: [...(name === NONE ? [] : [name]), ...ordered(on ? [...details, c.index] : details.filter((d) => d !== c.index))] })}>{c.label}</Check>
          ))}
        </Group>
      )}
      <div className="grid grid-cols-1 gap-4">
        <Choice
          label={m.money}
          value={amount.mode}
          options={[['signed', m.oneColumn], ['separate', m.twoColumns]]}
          onChange={(mode) => set({ amount: mode === 'signed' ? { mode, column: NONE, inverted: false } : { mode, debitColumn: NONE, creditColumn: NONE } })}
        />
        {amount.mode === 'signed' ? (
          <div>
            {pick(m.amount, amount.column, amounts, (column) => set({ amount: { ...amount, column } }))}
            <Check checked={amount.inverted} onChange={(inverted) => set({ amount: { ...amount, inverted } })}>{m.inverted}</Check>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pick(m.out, amount.debitColumn, amounts, (debitColumn) => set({ amount: { ...amount, debitColumn } }))}
            {pick(m.in, amount.creditColumn, amounts, (creditColumn) => set({ amount: { ...amount, creditColumn } }))}
          </div>
        )}
      </div>
      <p className="text-quiet">{m.leftOut}</p>
      <details>
        <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium underline decoration-edge underline-offset-4 hover:decoration-ink">{m.more}</summary>
        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
          <Field label={m.currency}>{(id) => <ColumnSelect id={id} value={mapping.currencyColumn ?? NONE} from={columns.filter((c) => c.holds === 'text')} columns={columns} optional onPick={(c) => set({ currencyColumn: c === NONE ? null : c })} />}</Field>
          <Field label={m.reference} hint={m.referenceHint}>{(id, note) => <ColumnSelect id={id} note={note} value={mapping.referenceColumn ?? NONE} from={columns.filter((c) => c.holds === 'text' || c.holds === 'amount')} columns={columns} optional onPick={(c) => set({ referenceColumn: c === NONE ? null : c })} />}</Field>
          <Field label={m.dateFormat}>{(id) => <Select id={id} value={mapping.dateFormat} onChange={(e) => set({ dateFormat: e.target.value as DateFormat })}>{DATE_FORMATS.map((f) => <option key={f}>{f}</option>)}</Select>}</Field>
          <Field label={m.headerRow}>{(id) => <Select id={id} value={mapping.headerRow} onChange={(e) => set({ headerRow: Number(e.target.value) })}>{rows.slice(0, 20).map((r, i) => <option key={i} value={i}>{`${i + 1}: ${r.filter(Boolean).join(', ').slice(0, 40)}`}</option>)}</Select>}</Field>
          <Field label={m.delimiter}>{(id) => <Select id={id} value={mapping.delimiter} onChange={(e) => onDelimiter(e.target.value as Delimiter)}>{DELIMITERS.map((d) => <option key={d} value={d}>{m.delimiters[d]}</option>)}</Select>}</Field>
          <Field label={m.encoding}>{(id) => <Select id={id} value={mapping.encoding} onChange={(e) => set({ encoding: e.target.value as Encoding })}>{ENCODINGS.map((e) => <option key={e} value={e}>{m.encodings[e]}</option>)}</Select>}</Field>
        </div>
      </details>
    </div>
  )
}

function ColumnSelect({ id, note, value, from, columns, optional = false, onPick }: { id: string; note?: string | undefined; value: number; from: Column[]; columns: Column[]; optional?: boolean; onPick: (column: number) => void }) {
  // What is chosen is always on the list, also when it looks unlikely.
  const chosen = from.some((c) => c.index === value) ? undefined : columns[value]
  return (
    <Select id={id} aria-describedby={note} value={value} onChange={(e) => onPick(Number(e.target.value))}>
      {(optional || value === NONE) && <option value={NONE} disabled={!optional}>{optional ? m.absent : m.choose}</option>}
      {[...(chosen ? [chosen] : []), ...from].map((c) => <option key={c.index} value={c.index}>{c.label}</option>)}
    </Select>
  )
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="text-small font-medium text-quiet">{title}</legend>
      <div className="mt-1">{children}</div>
      <p className="mt-1 text-small text-quiet">{hint}</p>
    </fieldset>
  )
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" className="size-5 shrink-0 accent-green" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0 break-words">{children}</span>
    </label>
  )
}
