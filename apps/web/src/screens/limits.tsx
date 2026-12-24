import { useQueryClient } from '@tanstack/react-query'
import type { CategoryDto, OverviewDto } from '@rappen/core'
import { type FormEvent, useId, useRef, useState } from 'react'
import { api } from '../lib/api.ts'
import { categoriesQuery, useCategories, useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button } from '../ui/basics.tsx'
import { Dialog, DialogFooter } from '../ui/dialog.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { useAction } from '../ui/use-action.ts'

const l = t.limits
const MOST = 2_000_000_000
type Amounts = [id: string, amount: number | null][]

export function Limits({ breakdown }: { breakdown: OverviewDto['breakdown'] }) {
  const { mains } = useCategories()
  const [open, setOpen] = useState(false)
  const some = mains.some((c) => c.limit !== null && !c.hidden)
  return (
    <>
      <Button kind="quiet" onClick={() => setOpen(true)}>{some ? l.title : l.set}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={l.title} lead={l.lead}>
        <LimitsForm breakdown={breakdown} done={() => setOpen(false)} />
      </Dialog>
    </>
  )
}

function LimitsForm({ breakdown, done }: { breakdown: OverviewDto['breakdown']; done: () => void }) {
  const { mains } = useCategories()
  const client = useQueryClient()
  const refresh = useRefreshLedger()
  const act = useAction()
  const id = useId()
  const usualOf = (id: string) => breakdown.find((b) => b.categoryId === id)?.usual ?? 0
  // As it was when the window opened: Undo goes back to this. First those with a limit, last those nothing is usually spent on.
  const [listed] = useState(() => {
    const place = (c: CategoryDto) => (c.limit !== null ? 0 : usualOf(c.id) > 0 ? 1 : 2)
    return mains.filter((c) => c.kind === 'FLEXIBLE' && !c.hidden).sort((a, b) => place(a) - place(b))
  })
  /** What was typed: null for an empty field, NaN for one that cannot be read. */
  const [typed, setTyped] = useState<Record<string, number | null>>({})
  /** Everything this window has sent. Undo leaves the rest alone, which the partner may have changed. */
  const sent = useRef(new Set<string>())
  const isBad = (amount: number | null | undefined) => amount !== null && amount !== undefined && !(amount >= 1 && amount <= MOST)

  const save = async (amounts: Amounts) => {
    try {
      // One after the other: what was saved stays saved if a later one fails.
      for (const [category, amount] of amounts) {
        sent.current.add(category)
        await api.put(`/categories/${category}/limit`, { amount })
      }
    } catch (error) {
      // The month behind the window shows what was saved before.
      void refresh()
      throw error
    } finally {
      await client.invalidateQueries({ queryKey: categoriesQuery.queryKey })
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (Object.values(typed).some(isBad)) return
    // Only fields touched here, so that nothing of the partner's is written over. Compared with what is stored now,
    // because a save that failed half way has already changed some.
    const changed = listed.filter((c) => c.id in typed && typed[c.id] !== mains.find((now) => now.id === c.id)?.limit)
    if (!changed.length) return done()
    const before = () => listed.filter((c) => sent.current.has(c.id)).map((c): Amounts[number] => [c.id, c.limit])
    act.mutate({ run: () => save(changed.map((c) => [c.id, typed[c.id]!])), say: l.saved, undo: () => save(before()) }, { onSuccess: done })
  }
  return (
    <form onSubmit={submit} noValidate>
      <ul className="border-t border-rule">
        {listed.map((c) => {
          const usual = usualOf(c.id)
          const bad = isBad(typed[c.id])
          const field = `${id}-${c.id}`
          return (
            <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_9.500rem] items-center gap-x-4 border-b border-rule py-3">
              <div className="min-w-0">
                <label htmlFor={field} className="block font-medium break-words">{c.name}</label>
                {usual > 0 && <p id={`${field}-usual`} className="text-small text-quiet">{l.usual(usual)}</p>}
              </div>
              <MoneyInput
                id={field}
                amount={c.limit}
                aria-invalid={bad}
                aria-describedby={[usual > 0 && `${field}-usual`, bad && `${field}-bad`].filter(Boolean).join(' ') || undefined}
                onAmount={(amount, isEmpty) => setTyped((old) => ({ ...old, [c.id]: isEmpty ? null : (amount ?? Number.NaN) }))}
              />
              {bad && <p id={`${field}-bad`} className="col-span-2 mt-1 text-right text-small text-red">{l.bad}</p>}
            </li>
          )
        })}
      </ul>
      <DialogFooter className="flex justify-end border-ink">
        <Button type="submit" kind="primary" className="!px-8" disabled={act.isPending || Object.values(typed).some(isBad)}>{t.common.save}</Button>
      </DialogFooter>
    </form>
  )
}
