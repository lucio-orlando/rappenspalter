import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type ForecastDto, type GoalDto, type GoalGoneDto, type GoalInput, goalOutlooks, type GoalOutlook, monthOf, predict, shiftMonth } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { forecastQuery, goalsQuery, meQuery } from '../lib/queries.ts'
import { monthName, t } from '../strings.ts'
import { AheadTabs } from '../ui/ahead-tabs.tsx'
import { Button, cx, Empty, ErrorNote, Field, Input, Loading, messageFor, Placeholder, ScreenTitle, Select } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { useAction } from '../ui/use-action.ts'

const g = t.goals
const MOST = 2_000_000_000
const YEARS_AHEAD = 10
/** Whole francs, rounded up: a little too much put aside does no harm, too little does. */
const francs = (amount: number) => Math.ceil(amount / 100) * 100

export function GoalsScreen() {
  const goals = useQuery(goalsQuery)
  const forecast = useQuery(forecastQuery)
  const error = goals.error ?? forecast.error
  return (
    <>
      <AheadTabs active="goals" />
      {error ? <ErrorNote error={error} onRetry={() => { void goals.refetch(); void forecast.refetch() }} />
        : goals.data && forecast.data ? <Goals goals={goals.data} data={forecast.data} /> : <GoalsLoading />}
    </>
  )
}

function Goals({ goals, data }: { goals: GoalDto[]; data: ForecastDto }) {
  const [editing, setEditing] = useState<GoalDto | 'new' | null>(null)
  // What is saved, not what somebody is typing under Forecast.
  const result = predict(data)
  const outlooks = goalOutlooks(goals, data.from, result)
  const open = [...outlooks.values()].filter((o) => o.state === 'open').length
  const add = <Button kind="primary" onClick={() => setEditing('new')}>{g.add}</Button>
  return (
    <div className="max-w-3xl">
      <ScreenTitle>{g.title}</ScreenTitle>
      {goals.length === 0 ? <div className="mt-8"><Empty title={g.empty} body={g.emptyBody}>{add}</Empty></div> : (
        <>
          <p className="text-quiet">{g.lead}</p>
          <div className="mt-6">{add}</div>
          <ul aria-label={g.title} className="mt-8 border-t border-ink">
            {goals.map((goal) => <Goal key={goal.id} goal={goal} outlook={outlooks.get(goal.id)!} onOpen={() => setEditing(goal)} />)}
          </ul>
          {open > 0 && (result ? <p className="mt-4 max-w-xl text-small text-quiet">{g.measured(data.from)}{open > 1 && ` ${g.order}`}</p> : (
            <p className="mt-4 max-w-xl text-quiet">{g.noForecast} <Link to="/ahead" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{g.toForecast}</Link></p>
          ))}
        </>
      )}
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? g.add : g.change} lead={g.both}>
        {editing && <GoalForm goal={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
      </Dialog>
    </div>
  )
}

function sentence(outlook: GoalOutlook) {
  if (outlook.state === 'reached') return g.reached
  if (outlook.state === 'past') return g.past(francs(outlook.missing))
  const amount = francs(outlook.perMonth)
  const { verdict } = outlook
  if (!verdict) return g.perMonth(amount)
  if (verdict.enough) return g.enough(amount)
  return verdict.readyBy ? g.later(amount, verdict.readyBy) : g.never(amount)
}

function Goal({ goal, outlook, onOpen }: { goal: GoalDto; outlook: GoalOutlook; onOpen: () => void }) {
  const tight = outlook.state === 'past' || (outlook.state === 'open' && outlook.verdict?.enough === false)
  return (
    <li className="relative border-b border-rule py-6 hover:bg-rule/30">
      <div className="flex flex-wrap items-center justify-between gap-x-6">
        {/* The whole entry opens the window: the button reaches over it. */}
        <h2 className="min-w-0 text-lead font-semibold tracking-tight">
          <button type="button" onClick={onOpen} className="min-h-11 text-left underline decoration-edge underline-offset-4 after:absolute after:inset-0">{goal.name}</button>
        </h2>
        <p className="text-quiet">{g.until(goal.month)}</p>
      </div>
      <p className="tabular-nums">{g.of(goal.saved, goal.amount)}</p>
      <div aria-hidden className="mt-2 h-3 overflow-hidden rounded-sm bg-rule">
        <div className="h-full bg-green" style={{ width: `${Math.min(100, (goal.saved / goal.amount) * 100)}%` }} />
      </div>
      <p className={cx('mt-3 text-lead', tight && 'text-ochre')}>{sentence(outlook)}</p>
    </li>
  )
}

/** What is wrong with an amount, or null. An empty field is not wrong. */
const problemOf = (amount: number | null, least: 0 | 1) =>
  amount === null ? null : Number.isNaN(amount) ? g.unreadable : amount < least ? (least ? g.tooSmall : g.negative) : amount > MOST ? g.tooLarge(MOST) : null

function GoalForm({ goal, onDone }: { goal: GoalDto | null; onDone: () => void }) {
  const act = useAction()
  const now = monthOf(useQuery(meQuery).data!.today)
  const [name, setName] = useState(goal?.name ?? '')
  // Null for an empty field, NaN for one that cannot be read.
  const [amount, setAmount] = useState<number | null>(goal?.amount ?? null)
  const [saved, setSaved] = useState<number | null>(goal?.saved ?? null)
  const [month, setMonth] = useState(goal?.month ?? shiftMonth(now, 12))
  const badAmount = problemOf(amount, 1)
  const badSaved = problemOf(saved, 0)
  const complete = name.trim() !== '' && amount !== null && !badAmount && !badSaved
  const read = (set: (amount: number | null) => void) => (next: number | null, isEmpty: boolean, isTooLarge: boolean) => set(isEmpty ? null : (next ?? (isTooLarge ? Infinity : Number.NaN)))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!complete) return
    const body: GoalInput = { name: name.trim(), amount, saved: saved ?? 0, month }
    if (!goal) return act.mutate({ run: () => api.post('/goals', body), say: g.added }, { onSuccess: onDone })
    const { id, ...before } = goal
    act.mutate({ run: () => api.put(`/goals/${id}`, body), say: g.saved, undo: () => api.put(`/goals/${id}`, { ...before, restore: true }) }, { onSuccess: onDone })
  }
  const remove = ({ id, ...before }: GoalDto) => {
    let gone: GoalGoneDto
    act.mutate({ run: async () => (gone = await api.delete<GoalGoneDto>(`/goals/${id}`)), say: g.deleted, undo: () => api.post('/goals', { ...before, ...gone, restore: true }) }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-5">
      <Field label={g.name}>{(id) => <Input id={id} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label={g.amount} error={badAmount}>{(id, note) => <MoneyInput id={id} aria-describedby={note} aria-invalid={badAmount !== null} amount={goal?.amount ?? null} onAmount={read(setAmount)} />}</Field>
      <Field label={g.putAside} hint={g.putAsideHint} error={badSaved}>{(id, note) => <MoneyInput id={id} aria-describedby={note} aria-invalid={badSaved !== null} amount={goal?.saved ?? null} onAmount={read(setSaved)} />}</Field>
      <MonthField month={month} now={now} kept={goal?.month} onChange={setMonth} />
      {act.isError && <p role="alert" className="text-red">{messageFor(act.error)}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        {goal && <Button kind="danger" className="mr-auto" disabled={act.isPending} onClick={() => remove(goal)}>{t.common.delete}</Button>}
        <Button onClick={onDone}>{t.common.cancel}</Button>
        <Button kind="primary" type="submit" disabled={!complete || act.isPending}>{t.common.save}</Button>
      </div>
    </form>
  )
}

/** Month and year as two lists: a field of type "month" is a plain text field in Safari and Firefox. */
function MonthField({ month, now, kept, onChange }: { month: string; now: string; kept: string | undefined; onChange: (month: string) => void }) {
  const [year, number] = month.split('-') as [string, string]
  const first = Number(now.slice(0, 4))
  // The year of an old or a far goal stays on offer.
  const years = [...new Set([...Array.from({ length: YEARS_AHEAD + 1 }, (_, i) => String(first + i)), ...(kept ? [kept.slice(0, 4)] : [])])].sort()
  /** Over, except for the month the goal already has. */
  const isOver = (value: string) => value < now && value !== kept
  // Back in the year of a goal that has passed, its own month is the only one that is left to pick.
  const pick = (value: string) => onChange(!isOver(value) ? value : kept?.slice(0, 4) === value.slice(0, 4) ? kept : now)
  return (
    <fieldset>
      <legend className="mb-1 block text-small font-medium text-quiet">{g.by}</legend>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-4">
        <Select aria-label={g.month} value={number} onChange={(e) => pick(`${year}-${e.target.value}`)}>
          {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => <option key={m} value={m} disabled={isOver(`${year}-${m}`)}>{monthName(`${year}-${m}`)}</option>)}
        </Select>
        <Select aria-label={g.year} value={year} onChange={(e) => pick(`${e.target.value}-${number}`)}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </Select>
      </div>
    </fieldset>
  )
}

const GoalsLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-64" />
    <Placeholder className="mt-2 h-6 w-96 max-w-full" />
    <Placeholder className="mt-6 h-11 w-52" />
    <Placeholder className="mt-8 h-40 max-w-3xl" />
  </Loading>
)
