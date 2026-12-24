import { useQueryClient } from '@tanstack/react-query'
import type { CategoryDto, OverviewDto, Typed } from '@rappen/core'
import { type FormEvent, useId, useState } from 'react'
import { api } from '../lib/api.ts'
import { categoriesQuery, useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button } from '../ui/basics.tsx'
import { Dialog, DialogFooter } from '../ui/dialog.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { useAction } from '../ui/use-action.ts'

const l = t.limits
type Amounts = { id: string; amount: number | null }[]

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
  const act = useAction()
  const id = useId()
  const usualOf = (id: string) => breakdown.find((b) => b.categoryId === id)?.usual ?? 0
  // As it was when the window opened: Undo goes back to this. First those with a limit, last those nothing is usually spent on.
  const [listed] = useState(() => {
    const place = (c: CategoryDto) => (c.limit !== null ? 0 : usualOf(c.id) > 0 ? 1 : 2)
    return mains.filter((c) => c.kind === 'FLEXIBLE' && !c.hidden).sort((a, b) => place(a) - place(b))
  })
  // Most categories need none. Those nothing is usually spent on wait behind a button.
  const known = listed.filter((c) => c.limit !== null || usualOf(c.id) > 0).length
  const [all, setAll] = useState(known === 0)
  const [typed, setTyped] = useState<Record<string, Typed>>({})
  const isGood = (amount: Typed): amount is number | null => amount === null || (typeof amount === 'number' && amount >= 1)
  const isBad = (amount: Typed | undefined) => amount !== undefined && !isGood(amount)

  /** All or none. After a refusal the categories are asked for too: somebody may have changed them. */
  const save = (amounts: Amounts) => api.put('/categories/limits', amounts).finally(() => client.invalidateQueries({ queryKey: categoriesQuery.queryKey }))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (Object.values(typed).some(isBad)) return
    // Only fields touched here and not already stored like this, so that neither this nor its Undo writes over the partner's.
    const changed = listed.filter((c) => c.id in typed && typed[c.id] !== mains.find((now) => now.id === c.id)?.limit)
    if (!changed.length) return done()
    const amounts = (of: (c: CategoryDto) => number | null) => changed.map((c) => ({ id: c.id, amount: of(c) }))
    const asTyped = ({ id }: CategoryDto) => (isGood(typed[id]!) ? typed[id] : null)
    act.mutate({ run: () => save(amounts(asTyped)), say: l.saved, undo: () => save(amounts((c) => c.limit)) }, { onSuccess: done })
  }
  return (
    <form onSubmit={submit} noValidate>
      <ul className="border-t border-rule">
        {(all ? listed : listed.slice(0, known)).map((c) => {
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
                onAmount={(amount) => setTyped((old) => ({ ...old, [c.id]: amount }))}
              />
              {bad && <p id={`${field}-bad`} className="col-span-2 mt-1 text-right text-small text-red">{l.bad}</p>}
            </li>
          )
        })}
      </ul>
      {!all && known < listed.length && <Button kind="quiet" className="mt-2" onClick={() => setAll(true)}>{t.overview.more(listed.length - known)}</Button>}
      <DialogFooter className="flex justify-end border-ink">
        <Button type="submit" kind="primary" className="!px-8" disabled={act.isPending || Object.values(typed).some(isBad)}>{t.common.save}</Button>
      </DialogFooter>
    </form>
  )
}
