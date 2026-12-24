import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ChangedDto, SortAgainDto } from '@rappen/core'
import { useEffect, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, sortAgainQuery, useCategories } from '../lib/queries.ts'
import { PUT_OFF } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button, cx } from './basics.tsx'
import { Dialog, DialogFooter } from './dialog.tsx'
import { useAction } from './use-action.ts'

const s = t.sortAgain
/** What fits on a phone without scrolling. */
const FIRST = 6
const LINE = 'sort-again'
const NOTES = 'sort-again-notes'

/** One line when the app knows a better place for rows from before. Without any, or after "Not now", nothing at all. */
export function SortAgain({ className, reload }: { className?: string; reload?: () => Promise<unknown> }) {
  const { data: me } = useQuery(meQuery)
  const { data, refetch } = useQuery(sortAgainQuery)
  const act = useAction()
  /** What the window says stays the same while the rows move. */
  const [shown, setShown] = useState<SortAgainDto | null>(null)
  const [, setPutOff] = useState(0)
  // On this device and for this person: with more to do than back then it asks again.
  const key = PUT_OFF + me?.id
  const rows = data?.rows
  useEffect(() => {
    // Rows that are gone no longer count, or as many new ones would stay unmentioned.
    if (rows !== undefined && rows < Number(localStorage.getItem(key))) localStorage.setItem(key, String(rows))
  }, [key, rows])
  if (!me || !data) return null

  const isAsked = data.rows > (Number(localStorage.getItem(key)) || 0)
  const open = async () => {
    const { data: now } = await refetch()
    if (now?.rows) setShown(now)
  }
  const later = () => {
    localStorage.setItem(key, String(shown!.rows))
    setPutOff(shown!.rows)
    setShown(null)
  }
  const sort = () => {
    act.mutate({
      run: async () => {
        const done = await api.post<ChangedDto>('/transactions/sort-again')
        await reload?.()
        return done
      },
      say: s.done,
      stays: () => true,
      undo: async ({ undo }) => {
        await api.post('/transactions/undo', undo)
        await reload?.()
      },
    }, { onSettled: () => setShown(null) })
  }
  return (
    <>
      {isAsked && (
        <div id={LINE} className={cx('flex max-w-2xl flex-wrap items-center gap-x-8 gap-y-1 border-l-4 border-green pl-4', className)}>
          <p className="min-w-0 text-balance">{s.line(data.rows)}</p>
          <Button kind="quiet" className="shrink-0" aria-haspopup="dialog" onClick={() => void open()}>{s.look}</Button>
        </div>
      )}
      <Dialog open={shown !== null} onClose={() => setShown(null)} title={s.title} lead={shown && s.lead(shown.rows, shown.unsorted)} onCloseAutoFocus={(event) => {
        // The line is gone, so the way on starts at the top of the page.
        if (document.getElementById(LINE)) return
        event.preventDefault()
        document.querySelector('h1')?.focus({ preventScroll: true })
      }}>
        {shown && <Places found={shown} busy={act.isPending} onSort={sort} onLater={later} />}
      </Dialog>
    </>
  )
}

/** In place of a result that these rows would change. The way there also brings back what was put off. */
export function SortFirst({ className }: { className?: string }) {
  const { data: me } = useQuery(meQuery)
  return (
    <div className={cx('max-w-2xl border-l-4 border-green pl-4', className)}>
      <p>{s.first}</p>
      <Button asChild kind="quiet"><Link to="/review" onClick={() => localStorage.removeItem(PUT_OFF + me?.id)}>{s.toReview}</Link></Button>
    </div>
  )
}

function Places({ found, busy, onSort, onLater }: { found: SortAgainDto; busy: boolean; onSort: () => void; onLater: () => void }) {
  const { name } = useCategories()
  const [all, setAll] = useState(false)
  const notes = [...(found.leaves.length > 0 ? [s.leaves(found.leaves.map(name))] : []), ...(found.changesBetween ? [s.between] : [])]
  // One more line is shorter than a button that says so.
  const isLong = found.moves.length > FIRST + 1
  const moves = isLong && !all ? found.moves.slice(0, FIRST) : found.moves
  return (
    <>
      <ul className="border-t border-rule">
        {moves.map(({ categoryId, rows }) => (
          <li key={categoryId} className="flex min-h-11 items-center justify-between gap-4 border-b border-rule py-1.5 leading-tight">
            <span className="min-w-0 break-words">{name(categoryId)}</span>{' '}
            <span className="shrink-0 tabular-nums"><span aria-hidden>{rows}</span><span className="sr-only">{s.rows(rows)}</span></span>
          </li>
        ))}
      </ul>
      {isLong && !all && <Button kind="quiet" className="mt-1" onClick={() => setAll(true)}>{s.more(found.moves.length - FIRST)}</Button>}
      <DialogFooter className="mt-4 flex flex-wrap gap-3 border-ink">
        {notes.length > 0 && <div id={NOTES} className="grid w-full gap-1">{notes.map((note) => <p key={note} className="text-balance break-words">{note}</p>)}</div>}
        <Button kind="primary" disabled={busy} aria-describedby={notes.length > 0 ? NOTES : undefined} onClick={onSort}>{s.sort}</Button>
        <Button disabled={busy} onClick={onLater}>{s.later}</Button>
      </DialogFooter>
    </>
  )
}
