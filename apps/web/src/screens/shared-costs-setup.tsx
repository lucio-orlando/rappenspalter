import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { isPlainDate, lastCompleteMonth, monthOf, type SharedCostsDto } from '@rappen/core'
import { type FormEvent, useId, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, useCategories } from '../lib/queries.ts'
import { dayYear, t } from '../strings.ts'
import { Button, Field, Input, Options } from '../ui/basics.tsx'
import { DialogFooter } from '../ui/dialog.tsx'
import { useAction } from '../ui/use-action.ts'

const s = t.shared
/** A year before this is one that is still being typed. */
const EARLIEST = '2000-01-01'

/** How it is shared, and from which day. The first time also what stays out, folded away. */
export function WayForm({ data, onDone }: { data: SharedCostsDto; onDone: () => void }) {
  const me = useQuery(meQuery).data!
  const act = useAction()
  const id = useId()
  const { rule, salaryPercent } = data
  // By salary without the salaries: nothing is picked for them.
  const [way, setWay] = useState(rule?.way === 'salary' && salaryPercent === null ? null : (rule?.way ?? 'half'))
  // A change starts with this month, never silently on the old day. A way that began later in this month keeps its
  // day, so that the days before it are not counted anew.
  const month = `${monthOf(me.today)}-01`
  const [preset] = useState(!rule ? `${lastCompleteMonth(me.today)}-01` : rule.from > month ? rule.from : month)
  const [from, setFrom] = useState(preset)
  const [own, setOwn] = useState(data.eachOwn)
  const [unfolded, setUnfolded] = useState(false)
  const badDay = !isPlainDate(from) || from > me.today || from < EARLIEST
  // The share that other salaries than back then would give, when the way stays by salary.
  const newShare = rule?.way === 'salary' && way === 'salary' && salaryPercent !== rule.myPercent ? salaryPercent : null
  const saysShare = newShare !== null && !badDay
  // A window that was only looked at writes nothing.
  const unchanged = rule !== null && way === rule.way && from === preset && newShare === null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (badDay || !way) return
    if (unchanged) return onDone()
    const chosen = { way, from, ...(rule ? {} : { eachOwn: own }) }
    act.mutate({ run: () => api.put('/shared-costs/rule', chosen), say: s.saved, ...(rule ? {} : { undo: () => api.post('/shared-costs/rule/undo', chosen) }) }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-6">
      <Options
        label={s.way}
        value={way}
        onChange={setWay}
        options={[
          { value: 'half', name: s.halfName, note: s.halfNote },
          {
            value: 'salary', name: s.salaryName, disabled: salaryPercent === null,
            note: salaryPercent === null ? s.salaryMissing : s.salaryNote(salaryPercent, me.partnerName, 100 - salaryPercent),
          },
        ]}
      />
      {salaryPercent === null && <Button asChild kind="quiet" className="-mt-4 justify-self-start"><Link to="/ahead">{s.toAhead}</Link></Button>}
      <Field label={s.from} error={badDay ? s.badDay : null} hint={!rule ? s.fromFirst : !unchanged && from <= rule.from ? s.again(dayYear(badDay ? rule.from : from)) : s.fromLater}>
        {(id, note) => <Input id={id} type="date" min={EARLIEST} max={me.today} aria-describedby={note} aria-invalid={badDay} value={from} onChange={(e) => setFrom(e.target.value)} />}
      </Field>
      {/* The share from before is only known since the last change. */}
      {saysShare && <p id={`${id}-share`} className="bg-ochre-soft px-4 py-3">{s.raise(from < rule!.from ? null : rule!.myPercent, newShare, dayYear(from))}</p>}
      {!rule && (
        <div>
          <Button kind="quiet" className="text-left" aria-expanded={unfolded} onClick={() => setUnfolded(!unfolded)}>{s.ownFold(own.length)}</Button>
          {unfolded && <CategoryChecks ticked={own} onChange={setOwn} />}
        </div>
      )}
      <Actions onCancel={onDone} disabled={!way || badDay || act.isPending} describedBy={saysShare ? `${id}-share` : undefined} />
    </form>
  )
}

/** What everybody pays alone. It has no days, so it is changed apart from the ways. */
export function OwnForm({ data, onDone }: { data: SharedCostsDto; onDone: () => void }) {
  const act = useAction()
  const [before] = useState(data.eachOwn)
  const [own, setOwn] = useState(before)
  const save = (ids: string[]) => api.put('/shared-costs/each-own', { ids })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (own.length === before.length && own.every((id) => before.includes(id))) return onDone()
    act.mutate({ run: () => save(own), say: s.saved, undo: () => save(before) }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit}>
      <CategoryChecks ticked={own} onChange={setOwn} />
      <Actions onCancel={onDone} disabled={act.isPending} />
    </form>
  )
}

function CategoryChecks({ ticked, onChange }: { ticked: string[]; onChange: (ids: string[]) => void }) {
  const { mains } = useCategories()
  // A hidden one is only listed while it is ticked, so that it can be taken off.
  // What people buy for themselves comes before rent and insurance.
  const listed = (['FLEXIBLE', 'FIXED'] as const).flatMap((kind) => mains.filter((c) => c.kind === kind && (!c.hidden || ticked.includes(c.id))))
  return (
    <>
      <p className="mt-2 text-small text-quiet">{s.ownLead}</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 border-t border-rule">
        {listed.map((c) => (
          <li key={c.id} className="border-b border-rule">
            <label className="flex h-full min-h-12 cursor-pointer items-center gap-3 py-2 leading-tight">
              <input type="checkbox" className="size-5 shrink-0 accent-green" checked={ticked.includes(c.id)} onChange={(e) => onChange(e.target.checked ? [...ticked, c.id] : ticked.filter((id) => id !== c.id))} />
              <span className="min-w-0 break-words">{c.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </>
  )
}

export const Actions = ({ onCancel, disabled, describedBy }: { onCancel: () => void; disabled: boolean; describedBy?: string | undefined }) => (
  <DialogFooter className="flex flex-wrap justify-end gap-3 border-rule">
    <Button onClick={onCancel}>{t.common.cancel}</Button>
    <Button kind="primary" type="submit" className="!px-8" aria-describedby={describedBy} disabled={disabled}>{t.common.save}</Button>
  </DialogFooter>
)
