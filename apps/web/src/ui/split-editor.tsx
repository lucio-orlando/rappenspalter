import { parseAmount, type SplitDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { plainAmount, t } from '../strings.ts'
import { Button, cx, Field, Input, Money } from './basics.tsx'
import { CategoryField } from './category-picker.tsx'

interface Part {
  key: number
  text: string
  categoryId: string
}
const LOOKS = ['bg-green', 'bg-ochre-mark', 'bg-ink', 'bg-edge', 'bg-pencil']
const plain = (amount: number) => plainAmount(Math.abs(amount))

/** The first part is always "the rest". Nobody has to do the sum, and it cannot be wrong. */
export function SplitEditor({ amount, splits, busy, onSave, onCancel }: {
  amount: number
  splits: readonly SplitDto[]
  busy: boolean
  onSave: (splits: { amount: number; categoryId: string }[]) => void
  onCancel: () => void
}) {
  const total = Math.abs(amount)
  const sign = Math.sign(amount)
  const [restCategory, setRestCategory] = useState(splits[0]?.categoryId ?? '')
  const [parts, setParts] = useState<Part[]>(() => {
    const others = splits.slice(1).map((s, key) => ({ key, text: plain(s.amount), categoryId: s.categoryId ?? '' }))
    return others.length ? others : [{ key: 0, text: '', categoryId: '' }]
  })
  const [touched, setTouched] = useState(false)
  const read = (text: string) => (text.trim() === '' ? null : parseAmount(text))
  const amounts = parts.map((p) => read(p.text))
  const rest = total - amounts.reduce<number>((n, a) => n + Math.max(0, a ?? 0), 0)
  const change = (key: number, patch: Partial<Part>) => setParts(parts.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const complete = rest > 0 && restCategory !== '' && parts.every((p, i) => (amounts[i] ?? 0) > 0 && p.categoryId !== '')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setTouched(true)
    if (!complete) return
    onSave([{ amount: sign * rest, categoryId: restCategory }, ...parts.map((p, i) => ({ amount: sign * amounts[i]!, categoryId: p.categoryId }))])
  }
  return (
    <form onSubmit={submit} noValidate>
      <div aria-hidden className="flex h-6 gap-0.5">
        {[Math.max(0, rest), ...amounts.map((a) => Math.max(0, a ?? 0))].map((a, i) => (
          <div key={i} className={cx('transition-[flex-grow] duration-200', LOOKS[i % LOOKS.length])} style={{ flexGrow: a, flexBasis: 0 }} />
        ))}
      </div>
      <p className="mt-3 text-small text-quiet">{t.split.restHint}</p>
      <div className={cx('mt-4 grid items-start gap-x-3 gap-y-4', parts.length > 1 ? 'grid-cols-[7.500rem_minmax(0,1fr)_2.750rem]' : 'grid-cols-[7.500rem_minmax(0,1fr)]')}>
        <div>
          <p className="mb-1 text-small font-medium text-quiet">{t.split.rest}</p>
          <output aria-live="polite" className={cx('flex min-h-11 items-center text-lead font-semibold tabular-nums', rest <= 0 && 'text-red')}>
            {plain(Math.max(0, rest))}
          </output>
        </div>
        <Field label={t.split.category} error={touched && !restCategory ? t.split.pick : null}>
          {(id, note) => <CategoryField id={id} label={t.split.category} describedBy={note} value={restCategory} onPick={setRestCategory} />}
        </Field>
        {parts.length > 1 && <span />}
        {parts.map((part, i) => (
          <div key={part.key} className="contents">
            <Field label={t.split.part(i + 2)} error={touched && !((amounts[i] ?? 0) > 0) ? t.split.unreadable : null}>
              {(id, note) => (
                <Input id={id} aria-describedby={note} inputMode="decimal" autoComplete="off" placeholder="0.00" autoFocus={i === 0 && !part.text} className="tabular-nums" value={part.text} onChange={(e) => change(part.key, { text: e.target.value })} />
              )}
            </Field>
            <Field label={t.split.category} error={touched && !part.categoryId ? t.split.pick : null}>
              {(id, note) => <CategoryField id={id} label={t.split.category} describedBy={note} value={part.categoryId} onPick={(categoryId) => change(part.key, { categoryId })} />}
            </Field>
            {parts.length > 1 && (
              <button type="button" aria-label={t.split.removePart(i + 2)} className="mt-6 grid size-11 place-items-center text-quiet hover:text-ink" onClick={() => setParts(parts.filter((p) => p.key !== part.key))}>
                <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 stroke-current stroke-2"><path d="m2 2 12 12M14 2 2 14" /></svg>
              </button>
            )}
          </div>
        ))}
      </div>
      {rest <= 0 && <p role="alert" className="mt-3 text-red">{t.split.tooMuch(-rest || 1)}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Button kind="quiet" onClick={() => setParts([...parts, { key: Math.max(...parts.map((p) => p.key)) + 1, text: '', categoryId: '' }])}>{t.split.add}</Button>
      </div>
      <div className="mt-6 flex justify-end gap-3">
        <Button onClick={onCancel}>{t.common.cancel}</Button>
        <Button kind="primary" type="submit" disabled={busy}>{t.split.save}</Button>
      </div>
      <p className="sr-only"><Money amount={amount} exact /></p>
    </form>
  )
}
