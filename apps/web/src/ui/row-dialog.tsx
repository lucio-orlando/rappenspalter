import { useMutation, useQuery } from '@tanstack/react-query'
import type { ChangedDto, RowDto, UndoDto, Visibility } from '@rappen/core'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, useCategories, useRefreshLedger } from '../lib/queries.ts'
import { chfExact, dayYear, t } from '../strings.ts'
import { Button, Choice, cx, Field } from './basics.tsx'
import { CategoryField } from './category-picker.tsx'
import { Dialog } from './dialog.tsx'
import { SplitEditor } from './split-editor.tsx'
import { TagField } from './tag-field.tsx'
import { useToast } from './toast.tsx'

/** Every change to rows, each with its way back. */
export function useRowActions() {
  const refresh = useRefreshLedger()
  const toast = useToast()
  const restore = async (undo: UndoDto) => {
    try {
      await api.post('/transactions/undo', undo)
      await refresh()
    } catch (error) {
      toast.fail(error)
    }
  }
  return useMutation({
    mutationFn: async ({ run, say }: { run: () => Promise<ChangedDto | void>; say: (changed: ChangedDto | void) => string }) => ({ changed: await run(), say }),
    onSuccess: async ({ changed, say }) => {
      await refresh()
      toast.say(say(changed), changed ? () => void restore(changed.undo) : undefined)
    },
    onError: toast.fail,
  })
}

export const LEVELS: readonly (readonly [Visibility, string])[] = [
  ['SHARED', t.privacy.level.SHARED],
  ['TOTAL_ONLY', t.privacy.level.TOTAL_ONLY],
  ['HIDDEN', t.privacy.level.HIDDEN],
]

export function RowDialog({ row, onClose }: { row: RowDto | null; onClose: () => void }) {
  return (
    <Dialog open={row !== null} onClose={onClose} title={row?.merchantName ?? ''} lead={row && `${chfExact(row.amount)}, ${dayYear(row.date)}`}>
      {row && <RowDetails key={row.id} row={row} onClose={onClose} />}
    </Dialog>
  )
}

function RowDetails({ row, onClose }: { row: RowDto; onClose: () => void }) {
  const { name } = useCategories()
  const { data: me } = useQuery(meQuery)
  const act = useRowActions()
  const partner = me?.partnerName ?? ''
  const current = row.splits[0]?.categoryId ?? ''
  const [picked, setPicked] = useState<string | null>(null)
  const [similar, setSimilar] = useState(false)
  const [splitting, setSplitting] = useState(false)
  const isSplit = row.splits.length > 1
  const size = Math.abs(row.amount)
  const range = similar ? { min: Math.floor((size * 8) / 10), max: Math.ceil((size * 12) / 10) } : undefined
  const affected = useQuery({
    queryKey: ['ledger', 'affected', row.id, picked, similar],
    queryFn: () => api.get<{ count: number }>(`/transactions/${row.id}/affected?categoryId=${picked}${range ? `&min=${range.min}&max=${range.max}` : ''}`),
    enabled: picked !== null && row.merchantId !== null,
  })
  const run = (work: () => Promise<ChangedDto | void>, say: (c: ChangedDto | void) => string) => act.mutate({ run: work, say }, { onSuccess: onClose })
  const setCategory = (scope: 'one' | 'always') =>
    run(
      () => api.post<ChangedDto>('/transactions/category', { ids: [row.id], categoryId: picked, scope, ...(scope === 'always' && range ? { range } : {}) }),
      (c) => t.row.changed(c ? c.changed : 1, name(picked)),
    )

  if (splitting) {
    return (
      <SplitEditor
        amount={row.amount}
        splits={row.splits}
        busy={act.isPending}
        onCancel={() => setSplitting(false)}
        onSave={(splits) => run(() => api.put<ChangedDto>(`/transactions/${row.id}/splits`, splits), () => t.split.saved)}
      />
    )
  }
  const note = { transfer: t.row.transferNote, 'card-bill': t.row.cardNote, 'missing-card': t.row.missingCardNote, normal: null }[row.type]
  const counted = row.type === 'normal' || row.type === 'missing-card'
  return (
    <div className="grid grid-cols-1 gap-6">
      {note && <p className="bg-ochre-soft px-4 py-3">{note}</p>}
      {counted && (
        <div>
          {isSplit ? (
            <ul className="border-t border-rule">
              {row.splits.map((s, i) => (
                <li key={i} className="flex justify-between border-b border-rule py-2">
                  <span>{name(s.categoryId)}</span>
                  <span className="tabular-nums">{chfExact(s.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Field label={t.row.category}>
              {(id) => <CategoryField id={id} label={t.row.category} value={picked ?? current} onPick={(next) => setPicked(next === current ? null : next)} />}
            </Field>
          )}
          {picked && (
            <div className="mt-4 animate-enter border-l-4 border-green pl-4">
              <p className="font-medium">{t.row.ask(row.merchantName, name(picked))}</p>
              <p aria-live="polite" className="mt-1 min-h-6 text-small text-quiet">{affected.data ? t.row.affected(affected.data.count) : ''}</p>
              <div className="mt-3 flex flex-wrap gap-3">
                <Button disabled={act.isPending} onClick={() => setCategory('one')}>{t.row.onlyThis}</Button>
                <Button kind="primary" disabled={act.isPending} onClick={() => setCategory('always')}>{t.row.always(row.merchantName)}</Button>
              </div>
              <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 accent-green" checked={similar} onChange={(e) => setSimilar(e.target.checked)} />
                <span>{t.row.amounts} <span className="text-quiet">{t.row.amountsHint(Math.floor((size * 8) / 10), Math.ceil((size * 12) / 10))}</span></span>
              </label>
            </div>
          )}
          {!picked && <Button kind="quiet" className="mt-1" onClick={() => setSplitting(true)}>{isSplit ? t.row.splitEdit : t.row.split}</Button>}
        </div>
      )}
      {!picked && (
        <>
          <TagField row={row} onDone={onClose} />
          {row.canHide ? (
            <Privacy value={row.visibility} partner={partner} onChange={(visibility) => run(() => api.post<ChangedDto>('/transactions/visibility', { ids: [row.id], visibility }), () => t.privacy.done(visibility, partner))} />
          ) : (
            counted && <p className="text-small text-quiet">{row.owner === 'partner' ? t.row.theirs(partner) : t.row.shared}</p>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 border-t border-rule pt-4 text-small">
            <dt className="text-quiet">{t.row.account}</dt>
            <dd>{row.accountName}</dd>
            <dt className="text-quiet">{t.row.bankText}</dt>
            <dd className="break-words">{row.text}</dd>
          </dl>
          {row.visibility === 'SHARED' && (row.type === 'normal' || row.type === 'transfer') && (
            <Button kind="quiet" className={cx('justify-self-start')} disabled={act.isPending} onClick={() => run(() => api.post(`/transactions/${row.type === 'normal' ? 'transfer' : 'not-transfer'}`, { ids: [row.id] }), () => (row.type === 'normal' ? t.row.marked : t.row.unmarked))}>
              {row.type === 'normal' ? t.row.markTransfer : t.row.notTransfer}
            </Button>
          )}
        </>
      )}
    </div>
  )
}

export function Privacy({ value, partner, onChange }: { value: Visibility; partner: string; onChange: (value: Visibility) => void }) {
  return (
    <div>
      <Choice label={t.row.privacy} value={value} options={LEVELS} onChange={onChange} />
      <p className="mt-2 text-small text-quiet">{t.privacy.explain(value, partner)}</p>
    </div>
  )
}
