import { useQuery } from '@tanstack/react-query'
import { type ChangedDto, isBetween, type RowDto, spendingSplits, type Visibility } from '@rappen/core'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, sharedCostsQuery, useCategories } from '../lib/queries.ts'
import { chfExact, dayYear, t } from '../strings.ts'
import { Button, Choice, cx, Field, Options } from './basics.tsx'
import { CategoryField } from './category-picker.tsx'
import { Dialog } from './dialog.tsx'
import { SplitEditor } from './split-editor.tsx'
import { TagField } from './tag-field.tsx'
import { rowChange, useAction } from './use-action.ts'

export const LEVELS: readonly (readonly [Visibility, string])[] = [
  ['SHARED', t.privacy.level.SHARED],
  ['TOTAL_ONLY', t.privacy.level.TOTAL_ONLY],
  ['HIDDEN', t.privacy.level.HIDDEN],
]

export function RowDialog({ row, onClose }: { row: RowDto | null; onClose: () => void }) {
  // A category that was picked and not answered further counts for this row. Closing must not lose it without a word.
  const leaveRef = useRef<(() => void) | null>(null)
  return (
    <Dialog open={row !== null} onClose={() => (leaveRef.current ?? onClose)()} title={row?.merchantName ?? ''} lead={row && `${chfExact(row.amount)}, ${dayYear(row.date)}`}>
      {row && <RowDetails key={row.id} row={row} leaveRef={leaveRef} onClose={onClose} />}
    </Dialog>
  )
}

function RowDetails({ row, leaveRef, onClose }: { row: RowDto; leaveRef: RefObject<(() => void) | null>; onClose: () => void }) {
  const { name } = useCategories()
  const { data: me } = useQuery(meQuery)
  const act = useAction()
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
  const change = (run: () => Promise<ChangedDto>, say: (changed: number) => string) => act.mutate(rowChange(run, say), { onSuccess: onClose })
  const mark = (path: string, body: object, say: string) => act.mutate({ run: () => api.post(path, { ids: [row.id], ...body }), say }, { onSuccess: onClose })
  const setCategory = (scope: 'one' | 'always', isLeaving = false) =>
    change(
      () => api.post<ChangedDto>('/transactions/category', { ids: [row.id], categoryId: picked, scope, ...(scope === 'always' && range ? { range } : {}) }),
      (changed) => (isLeaving ? t.row.onlyRowChanged : t.row.changed(changed, name(picked))),
    )
  useEffect(() => {
    leaveRef.current = picked && !act.isPending ? () => setCategory('one', true) : null
    return () => void (leaveRef.current = null)
  })

  if (splitting) {
    return (
      <SplitEditor
        amount={row.amount}
        splits={row.splits}
        busy={act.isPending}
        onCancel={() => setSplitting(false)}
        onSave={(splits) => change(() => api.put<ChangedDto>(`/transactions/${row.id}/splits`, splits), () => t.split.saved)}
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
                <Button disabled={act.isPending} onClick={() => setCategory('always')}>{affected.data?.count ? t.row.all(affected.data.count + 1, row.merchantName) : t.row.always(row.merchantName)}</Button>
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
          <TagField rows={[row]} onDone={onClose} />
          <WhoFor row={row} partner={partner} onDone={onClose} />
          {row.canHide ? (
            <Privacy value={row.visibility} partner={partner} onChange={(visibility) => change(() => api.post<ChangedDto>('/transactions/visibility', { ids: [row.id], visibility }), () => t.privacy.done(visibility, partner))} />
          ) : (
            counted && <p className="text-small text-quiet">{row.owner === 'partner' ? t.row.theirs(partner) : t.row.shared}</p>
          )}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1 border-t border-rule pt-4 text-small">
            {row.accountName && <><dt className="text-quiet">{t.row.account}</dt><dd>{row.accountName}</dd></>}
            <dt className="text-quiet">{t.row.bankText}</dt>
            <dd className="break-words">{row.text}</dd>
          </dl>
          {row.visibility === 'SHARED' && (row.type === 'normal' || row.type === 'transfer' || (row.type === 'card-bill' && row.byHand && row.owner === 'me')) && (
            <div className="grid justify-items-start">
            <Button kind="quiet" className={cx('justify-self-start')} disabled={act.isPending} onClick={() => (row.type === 'normal' ? mark('/transactions/transfer', {}, t.row.marked) : mark('/transactions/not-transfer', {}, t.row.unmarked))}>
              {row.type === 'normal' ? t.row.markTransfer : row.type === 'transfer' ? t.row.notTransfer : t.row.notCardBill}
            </Button>
            {row.canPayCard && <Button kind="quiet" disabled={act.isPending} onClick={() => mark('/transactions/transfer', { paysCard: true }, t.row.paysCardDone)}>{t.row.paysCard}</Button>}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** As the choices say it, from the side of the one looking. A row says it from the side of whose account it is on. */
type Who = 'both' | 'me' | 'partner'

/** While costs are shared: who a purchase on an own account was for. */
function WhoFor({ row, partner, onDone }: { row: RowDto; partner: string; onDone: () => void }) {
  const { data } = useQuery(sharedCostsQuery)
  const { byId } = useCategories()
  const act = useAction()
  const [picked, setPicked] = useState<Who | null>(null)
  /** The arrows go through the choices one by one, so with them it is Save that says which one it is. */
  const byArrow = useRef(false)
  const spending = spendingSplits(row, byId)
  // Before the first day nothing is counted, so there the answer would change nothing.
  if (!data || !isBetween({ ...row, ownerId: row.owner === 'both' ? null : row.owner }, data.since) || spending.length === 0) return null

  const mine = row.owner === 'me'
  const seen = (paidFor: NonNullable<RowDto['paidFor']>): Who => (paidFor === 'both' ? 'both' : (paidFor === 'owner') === mine ? 'me' : 'partner')
  const stored = (who: Who) => (who === 'both' ? 'both' : (who === 'me') === mine ? 'owner' : 'partner')
  // Until somebody picks one, the categories say it, and with a split they may not agree.
  const alone = spending.map((s) => data.eachOwn.includes(byId.get(s.categoryId ?? '')?.parentId ?? s.categoryId ?? ''))
  const shown = row.paidFor ? seen(row.paidFor) : alone.every(Boolean) ? seen('owner') : alone.some(Boolean) ? null : 'both'
  const say = (paidFor: RowDto['paidFor']) => api.post('/transactions/paid-for', { ids: [row.id], paidFor })
  const save = (who: Who) => act.mutate({ run: () => say(stored(who)), say: t.shared.saved, undo: () => say(row.paidFor) }, { onSuccess: onDone })
  return (
    <div onKeyDown={(event) => (byArrow.current = event.key.startsWith('Arrow'))} onPointerDown={() => (byArrow.current = false)}>
      <Options
        label={t.shared.whoFor}
        // The pick shows at once; refused, the choice falls back.
        value={act.isError ? shown : (picked ?? shown)}
        options={[{ value: 'both', name: t.shared.forBoth }, { value: 'me', name: t.shared.onlyMe }, { value: 'partner', name: t.shared.onlyThem(partner) }]}
        onChange={(who) => {
          if (act.isPending) return
          act.reset()
          setPicked(who)
          if (!byArrow.current) save(who)
        }}
      />
      {picked && picked !== shown && !act.isPending && !act.isError && <Button kind="primary" className="mt-3" onClick={() => save(picked)}>{t.common.save}</Button>}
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
