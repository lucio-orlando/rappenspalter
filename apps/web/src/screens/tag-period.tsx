import { useQuery } from '@tanstack/react-query'
import { type RowDto, spendingSplits, type TagCandidatesDto, type TagDto } from '@rappen/core'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { useCategories } from '../lib/queries.ts'
import { chfExact, day, t } from '../strings.ts'
import { Button, ErrorNote, Field, Input, Loading, Money, Placeholder } from '../ui/basics.tsx'
import { Dialog, DialogFooter } from '../ui/dialog.tsx'
import { useAction } from '../ui/use-action.ts'

const p = t.tags.period

/** "1 to 20 July was Italy": pick the days, look over what is in them, add it. */
export function TagPeriod({ tag, open, onClose }: { tag: TagDto; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t.tags.add} lead={tag.name}>
      <Period tag={tag} onClose={onClose} />
    </Dialog>
  )
}

function Period({ tag, onClose }: { tag: TagDto; onClose: () => void }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const act = useAction()
  // A year that is still being typed is no day yet.
  const complete = from >= '1900' && to >= '1900'
  const { data, error, refetch } = useQuery({
    queryKey: ['ledger', 'tags', tag.id, 'candidates', from, to],
    queryFn: () => api.get<TagCandidatesDto>(`/tags/${tag.id}/candidates?from=${from}&to=${to}`),
    // Once added, the list is not asked for again: it would empty itself while the window closes.
    enabled: complete && from <= to && !act.isPending && !act.isSuccess,
    gcTime: 0,
  })
  const add = (ids: string[]) => {
    const change = (patch: 'add' | 'remove') => api.post(`/tags/${tag.id}/rows`, { add: [], remove: [], [patch]: ids })
    // None of the candidates had the tag, so taking them all off again is the old state.
    act.mutate({ run: () => change('add'), say: p.added(ids.length), undo: () => change('remove') }, { onSuccess: onClose })
  }
  return (
    <div>
      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <Field label={p.from}>{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}</Field>
        <Field label={p.to}>{(id) => <Input id={id} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />}</Field>
      </div>
      {!complete ? <p className="mt-6 text-quiet">{p.pick}</p>
        : from > to ? <p role="status" className="mt-6 text-quiet">{p.backwards}</p>
        : error ? <div className="mt-6"><ErrorNote error={error} onRetry={() => void refetch()} /></div>
        : !data ? <Loading><Placeholder className="mt-6 h-48" /></Loading>
        : data.rows.length === 0 ? <p role="status" className="mt-6 text-quiet">{p.nothing}</p>
        : <Candidates key={`${from} ${to}`} data={data} busy={act.isPending} onAdd={add} />}
    </div>
  )
}

function Candidates({ data, busy, onAdd }: { data: TagCandidatesDto; busy: boolean; onAdd: (ids: string[]) => void }) {
  const { byId, name } = useCategories()
  const suggested = new Set(data.suggested)
  // What was chosen, not what is ticked: the list can be asked for again, and a new row in it starts like the others.
  const [all, setAll] = useState<boolean | null>(null)
  const [own, setOwn] = useState<ReadonlyMap<string, boolean>>(new Map())
  const isTicked = (id: string) => own.get(id) ?? all ?? suggested.has(id)
  const tickAll = (next: boolean) => {
    setAll(next)
    setOwn(new Map())
  }
  const spent = (row: RowDto) => spendingSplits(row, byId).reduce((sum, s) => sum - s.amount, 0)
  const chosen = data.rows.filter((row) => isTicked(row.id))
  const line = (row: RowDto) => (
    <li key={row.id} className="border-b border-rule">
      <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
        {/* Room below, so that a row reached with the keyboard is not under the bar. */}
        <input type="checkbox" className="size-5 shrink-0 scroll-mb-32 accent-green" data-spent={spent(row)} checked={isTicked(row.id)} onChange={(e) => setOwn(new Map(own).set(row.id, e.target.checked))} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block font-medium break-words">{row.merchantName}</span>
          <span className="mt-0.5 block text-small text-quiet">{`${day(row.date)}, ${row.splits.length > 1 ? t.rows.split(row.splits.length) : name(row.splits[0]?.categoryId ?? null)}`}</span>
        </span>
        <Money amount={row.amount} exact />
      </label>
    </li>
  )
  const anyway = data.rows.filter((row) => !suggested.has(row.id))
  return (
    <>
      {data.more && <p className="mt-6 bg-ochre-soft px-4 py-3">{p.more}</p>}
      <div className="mt-4 flex flex-wrap gap-x-8">
        <Button kind="quiet" onClick={() => tickAll(true)}>{p.tickAll}</Button>
        <Button kind="quiet" onClick={() => tickAll(false)}>{p.tickNone}</Button>
      </div>
      <ul className="mt-2 border-t border-rule empty:hidden">{data.rows.filter((row) => suggested.has(row.id)).map(line)}</ul>
      {anyway.length > 0 && (
        <section aria-label={p.anyway} className="mt-8">
          <h3 className="font-semibold">{p.anyway}</h3>
          <p className="text-small text-quiet">{p.anywayHint}</p>
          <ul className="mt-2 border-t border-rule">{anyway.map(line)}</ul>
        </section>
      )}
      <DialogFooter className="flex items-center justify-between gap-4 border-ink">
        <p role="status" className="min-w-0 leading-tight">
          <span className="block text-lead font-semibold tabular-nums">{chfExact(chosen.reduce((sum, row) => sum + spent(row), 0))}</span>
          <span className="block text-small text-quiet">{t.tags.rows(chosen.length)}</span>
        </p>
        <Button kind="primary" className="!px-8" disabled={busy || chosen.length === 0} onClick={() => onAdd(chosen.map((row) => row.id))}>{p.add}</Button>
      </DialogFooter>
    </>
  )
}
