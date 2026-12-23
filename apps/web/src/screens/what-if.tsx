import { useQuery } from '@tanstack/react-query'
import { type ScenarioChange, type ScenarioDto, simulate, type SimulationResult, type SimulatorDto } from '@rappen/core'
import { type ReactNode, useMemo, useState } from 'react'
import { api } from '../lib/api.ts'
import { simulatorQuery, useCategories } from '../lib/queries.ts'
import { monthYear, t } from '../strings.ts'
import { Button, Choice, cx, Empty, ErrorNote, Field, Hero, ImportFile, Input, Loading, Money, Placeholder, ScreenTitle, Select } from '../ui/basics.tsx'
import { AheadTabs } from '../ui/ahead-tabs.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { SquareChart, squareValue, type SquareColumn } from '../ui/square-chart.tsx'
import { useAction } from '../ui/use-action.ts'
import { useRows } from '../ui/use-width.ts'

const w = t.whatIf
interface Draft {
  key: number
  change: ScenarioChange
}
const ROWS = 12

export const WhatIfScreen = () => (
  <>
    <AheadTabs active="whatIf" />
    <WhatIf />
  </>
)

function WhatIf() {
  const { data, error, refetch } = useQuery(simulatorQuery)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data) return <WhatIfLoading />
  if (data.base.months.length < 3) {
    return (
      <>
        <ScreenTitle className="mb-6">{w.title}</ScreenTitle>
        <Empty title={w.empty.title} body={w.empty.body}><ImportFile /></Empty>
      </>
    )
  }
  return <Simulator data={data} />
}

function Simulator({ data }: { data: SimulatorDto }) {
  const act = useAction()
  const first = data.scenarios[0] ?? null
  const [open, setOpen] = useState<ScenarioDto | null>(first)
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(first))
  const [balance, setBalance] = useState<number | null>(first?.startBalance ?? null)
  const [name, setName] = useState(first?.name ?? '')
  const [version, setVersion] = useState(0)

  const changes = drafts.map((d) => d.change)
  const start = balance ?? 0
  const before = useMemo(() => simulate(data.base, [], start), [data.base, start])
  const after = simulate(data.base, changes, start)

  const load = (scenario: ScenarioDto | null) => {
    setOpen(scenario)
    setDrafts(toDrafts(scenario))
    setBalance(scenario?.startBalance ?? balance)
    setName(scenario?.name ?? '')
    setVersion((v) => v + 1)
  }
  const save = () => {
    const body = { name: name.trim(), startBalance: start, changes }
    act.mutate({
      run: async () => setOpen(await (open ? api.put<ScenarioDto>(`/simulator/scenarios/${open.id}`, body) : api.post<ScenarioDto>('/simulator/scenarios', body))),
      say: w.saved,
    })
  }
  const put = (key: number, change: ScenarioChange) => setDrafts(drafts.map((d) => (d.key === key ? { key, change } : d)))
  const add = (change: ScenarioChange) => setDrafts([...drafts, { key: Math.max(0, ...drafts.map((d) => d.key)) + 1, change }])

  return (
    <div>
      <ScreenTitle>{w.title}</ScreenTitle>
      <p className="text-quiet">{w.lead}</p>
      {data.scenarios.length > 0 && (
        <div role="group" aria-label={w.open} className="mt-5 flex flex-wrap gap-x-7 border-b border-rule">
          {data.scenarios.map((s) => <Tab key={s.id} active={s.id === open?.id} onClick={() => load(s)}>{s.name}</Tab>)}
          <Tab active={open === null} onClick={() => load(null)}>{w.untitled}</Tab>
        </div>
      )}
      <div className="mt-8 grid gap-x-16 gap-y-12 xl:grid-cols-[24rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section aria-label={w.changes} key={version} className="order-last lg:order-first">
          <h2 className="mb-3 text-lead font-semibold tracking-tight">{w.changes}</h2>
          <ul>
            {drafts.map(({ key, change }) => (
              <li key={key} className="animate-enter border-t border-rule py-5">
                <ChangeEditor change={change} data={data} onChange={(next) => put(key, next)} onRemove={() => setDrafts(drafts.filter((d) => d.key !== key))} />
              </li>
            ))}
          </ul>
          <AddChange data={data} first={drafts.length === 0} onAdd={add} />
          <div className="mt-8">
            <Field label={w.balance} hint={w.balanceHint}>{(id, note) => <MoneyInput id={id} aria-describedby={note} amount={balance} onAmount={setBalance} />}</Field>
          </div>
          {drafts.length > 0 && (
            <form className="mt-8 border-t border-rule pt-5" onSubmit={(e) => { e.preventDefault(); save() }}>
              <Field label={w.saveAs}>{(id) => <Input id={id} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                <Button type="submit" disabled={act.isPending || !name.trim()}>{open ? w.update : w.save}</Button>
                {open && <Button kind="quiet" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.delete(`/simulator/scenarios/${open.id}`), say: w.deleted }, { onSuccess: () => load(data.scenarios.find((s) => s.id !== open.id) ?? null) })}>{t.common.delete}</Button>}
              </div>
            </form>
          )}
        </section>
        {/* On a phone the result scrolls away while a change is typed in, so its main number stays. */}
        {changes.length > 0 && (
          <div aria-hidden className="fixed inset-x-0 bottom-[calc(3.550rem+env(safe-area-inset-bottom))] z-10 flex items-baseline justify-between gap-4 border-t border-rule bg-paper px-5 py-2.5 md:px-10 short:hidden lg:hidden">
            <span className="text-small text-quiet">{w.sofar}</span>
            <span><Money amount={after.typicalMonth} className="font-bold" /> <span className="text-small whitespace-nowrap text-quiet">{w.diff(after.typicalMonth - before.typicalMonth)}</span></span>
          </div>
        )}
        <Result before={before} after={after} changed={changes.length > 0} hasBalance={balance !== null} />
      </div>
    </div>
  )
}
const toDrafts = (scenario: ScenarioDto | null): Draft[] => scenario?.changes.map((change, i) => ({ key: i + 1, change })) ?? []

const Tab = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={active} onClick={onClick} className={cx('-mb-px min-h-11 min-w-11 border-b-4 text-left transition-colors', active ? 'border-green font-semibold' : 'border-transparent text-quiet hover:text-ink')}>{children}</button>
)

function Result({ before, after, changed, hasBalance }: { before: SimulationResult; after: SimulationResult; changed: boolean; hasBalance: boolean }) {
  const rows = useRows(ROWS)
  const columns: SquareColumn[] = before.months.map((m, i) => ({ month: m.month, bars: changed ? [{ value: m.net, tone: 'before' }, { value: after.months[i]!.net, tone: 'now' }] : [{ value: m.net, tone: 'before' }] }))
  const metrics: [string, number, number, string?][] = [
    [w.typical, before.typicalMonth, after.typicalMonth],
    [w.worst, before.worstMonth.net, after.worstMonth.net, monthYear(after.worstMonth.month)],
    [w.yearly, before.yearlyTotal, after.yearlyTotal],
    ...(hasBalance ? [[w.lowest, before.lowestBalance.balance, after.lowestBalance.balance, monthYear(after.lowestBalance.month)] as [string, number, number, string]] : []),
  ]
  return (
    <section aria-label={w.result} className="min-w-0 lg:sticky lg:top-10 lg:self-start">
      <div aria-live="polite" aria-atomic>
        <p className="text-title font-semibold tracking-tight">{w.sentenceHead}</p>
        <p><Hero amount={after.typicalMonth} /></p>
        {changed ? <p className="text-title font-semibold tracking-tight">{w.diff(after.typicalMonth - before.typicalMonth)}</p> : <p className="mt-2 text-lead text-quiet">{w.sentence(0, 0)}</p>}
      </div>
      <div className="mt-8">
        <SquareChart columns={columns} rows={rows} text={w.chartText(before.months.map((m, i) => ({ month: m.month, before: m.net, after: after.months[i]!.net })))} />
        <p className="mt-1 flex flex-wrap items-center gap-x-5 text-small text-quiet">
          <span className="flex items-center gap-2"><span aria-hidden className="size-3 bg-pencil" />{w.today}</span>
          {changed && <span className="flex items-center gap-2"><span aria-hidden className="size-3 bg-green" />{w.scenario}</span>}
          <span>{t.overview.square(squareValue(columns, changed ? 1 : 2, rows))}</span>
        </p>
      </div>
      <table className="mt-8 w-full">
        <thead>
          <tr className="border-b border-ink text-small text-quiet">
            <th scope="col" className="py-2 text-left font-medium"><span className="sr-only">{w.result}</span></th>
            <th scope="col" className="py-2 pl-3 text-right font-medium">{w.today}</th>
            {changed && <th scope="col" className="py-2 pl-3 text-right font-medium">{w.scenario}</th>}
          </tr>
        </thead>
        <tbody>
          {metrics.map(([label, now, then, hint]) => (
            <tr key={label} className="border-b border-rule align-baseline">
              <th scope="row" className="py-2.5 text-left font-normal">{label}{hint && <span className="block text-small text-quiet">{hint}</span>}</th>
              <td className="pl-3 text-right text-quiet"><Money amount={now} /></td>
              {changed && <td className={cx('pl-3 text-right font-semibold', then < 0 && 'text-ochre')}><Money amount={then} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function AddChange({ data, first, onAdd }: { data: SimulatorDto; first: boolean; onAdd: (change: ScenarioChange) => void }) {
  const [asking, setAsking] = useState(false)
  const income = data.incomeSources[0]
  const bill = data.bills[0]
  const category = [...data.categories].sort((a, b) => b.typical - a.typical)[0]
  const kinds: [string, ScenarioChange | undefined][] = [
    [w.salary, income && { type: 'net-income', sourceId: income.id, amount: income.typical }],
    [w.bill, bill && { type: 'replace-bill', billId: bill.id, amount: bill.perPayment }],
    [w.category, category && { type: 'scale-category', categoryId: category.id, percent: 100 }],
    [w.monthly, { type: 'add-monthly', label: '', amount: 0 }],
    [w.once, { type: 'add-once', label: '', amount: 0, monthIndex: data.base.months.length - 1 }],
  ]
  if (!first && !asking) return <div className="border-t border-rule pt-4"><Button onClick={() => setAsking(true)}>{w.add}</Button></div>
  return (
    <ul aria-label={w.addWhat} className="border-t border-rule">
      {kinds.map(([label, change]) => change && (
        <li key={label} className="border-b border-rule">
          <button type="button" className="flex min-h-12 w-full items-center justify-between text-left font-medium transition-colors hover:text-green" onClick={() => { onAdd(change); setAsking(false) }}>
            {label}
            <svg aria-hidden viewBox="0 0 16 16" className="size-4 stroke-current stroke-2"><path d="M8 2v12M2 8h12" /></svg>
          </button>
        </li>
      ))}
    </ul>
  )
}

function ChangeEditor({ change, data, onChange, onRemove }: { change: ScenarioChange; data: SimulatorDto; onChange: (change: ScenarioChange) => void; onRemove: () => void }) {
  const { name } = useCategories()
  const title = { 'net-income': w.salary, 'replace-bill': w.bill, 'scale-category': w.category, 'add-monthly': w.monthly, 'add-once': w.once }[change.type]
  const body = () => {
    switch (change.type) {
      case 'net-income': {
        const source = data.incomeSources.find((s) => s.id === change.sourceId)
        return (
          <>
            <Select aria-label={w.whichSalary} value={change.sourceId} onChange={(e) => onChange({ ...change, sourceId: e.target.value, amount: data.incomeSources.find((s) => s.id === e.target.value)!.typical })}>
              {data.incomeSources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <NewAmount key={change.sourceId} label={w.newNet} today={source?.typical ?? 0} amount={change.amount} onAmount={(amount) => onChange({ ...change, amount })} />
            <p className="text-small text-quiet">{w.salaryNote}</p>
          </>
        )
      }
      case 'replace-bill': {
        const bill = data.bills.find((x) => x.id === change.billId)
        return (
          <>
            <Select aria-label={w.whichBill} value={change.billId} onChange={(e) => onChange({ ...change, billId: e.target.value, amount: data.bills.find((x) => x.id === e.target.value)!.perPayment })}>
              {data.bills.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
            {bill && <NewAmount key={change.billId} label={w.billPer(bill.interval)} today={bill.perPayment} amount={change.amount} onAmount={(amount) => onChange({ ...change, amount })} />}
          </>
        )
      }
      case 'scale-category': {
        const typical = data.categories.find((c) => c.id === change.categoryId)?.typical ?? 0
        return (
          <>
            <Select aria-label={t.rows.category} value={change.categoryId} onChange={(e) => onChange({ ...change, categoryId: e.target.value })}>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{name(c.id)}</option>)}
            </Select>
            <div>
              <p className="flex justify-between gap-4"><span className="font-semibold">{w.percent(change.percent - 100)}</span><span className="text-quiet">{w.about(Math.round((typical * change.percent) / 100))}</span></p>
              <input type="range" aria-label={w.slider(name(change.categoryId))} aria-valuetext={w.percent(change.percent - 100)} min={0} max={200} step={5} value={change.percent} onChange={(e) => onChange({ ...change, percent: Number(e.target.value) })} className="h-11 w-full cursor-pointer accent-green" />
            </div>
          </>
        )
      }
      case 'add-monthly':
      case 'add-once':
        return <Extra change={change} data={data} onChange={onChange} />
    }
  }
  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-semibold">{title}</h3>
        <Button kind="quiet" className="-my-2 text-small" aria-label={w.remove(title)} onClick={onRemove}>{t.common.remove}</Button>
      </div>
      {body()}
    </div>
  )
}

/** What something would cost or bring instead. Without a readable amount, nothing changes, and the field says so. */
function NewAmount({ label, today, amount, onAmount }: { label: string; today: number; amount: number; onAmount: (amount: number) => void }) {
  const [state, setState] = useState<'ok' | 'empty' | 'unreadable'>('ok')
  return (
    <Field label={label} hint={state === 'empty' ? w.asToday(today) : w.now(today)} error={state === 'unreadable' ? w.unreadable : null}>
      {(id, note) => (
        <MoneyInput
          id={id}
          aria-describedby={note}
          aria-invalid={state === 'unreadable'}
          amount={amount}
          onAmount={(next, isEmpty) => {
            const usable = next !== null && next >= 0
            setState(usable ? 'ok' : isEmpty ? 'empty' : 'unreadable')
            onAmount(usable ? next : today)
          }}
        />
      )}
    </Field>
  )
}

type ExtraChange = Extract<ScenarioChange, { type: 'add-monthly' | 'add-once' }>
function Extra({ change, data, onChange }: { change: ExtraChange; data: SimulatorDto; onChange: (change: ScenarioChange) => void }) {
  const [direction, setDirection] = useState<'cost' | 'income'>(change.amount > 0 ? 'income' : 'cost')
  const signed = (amount: number, d = direction) => (d === 'cost' ? -Math.abs(amount) : Math.abs(amount))
  return (
    <>
      <Field label={w.label}>{(id) => <Input id={id} maxLength={60} value={change.label} onChange={(e) => onChange({ ...change, label: e.target.value })} />}</Field>
      <div className="flex flex-wrap items-end gap-4">
        <Choice label={w.direction} value={direction} options={[['cost', w.cost], ['income', w.income]]} onChange={(d) => { setDirection(d); onChange({ ...change, amount: signed(change.amount, d) }) }} />
        <div className="min-w-32 flex-1"><Field label={w.amount}>{(id) => <MoneyInput id={id} amount={change.amount === 0 ? null : Math.abs(change.amount)} onAmount={(amount) => onChange({ ...change, amount: signed(amount ?? 0) })} />}</Field></div>
      </div>
      {change.type === 'add-once' && (
        <Field label={w.inMonth}>{(id) => <Select id={id} value={change.monthIndex} onChange={(e) => onChange({ ...change, monthIndex: Number(e.target.value) })}>{data.base.months.map((m, i) => <option key={m.month} value={i}>{monthYear(m.month)}</option>)}</Select>}</Field>
      )}
    </>
  )
}

const WhatIfLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-32" />
    <Placeholder className="mt-2 h-6 w-96 max-w-full" />
    <div className="mt-12 grid gap-16 lg:grid-cols-[20rem_1fr]">
      <Placeholder className="hidden h-96 lg:block" />
      <div><Placeholder className="h-9 w-72" /><Placeholder className="mt-3 h-[calc(var(--text-hero)*0.95)] w-80 max-w-full" /><div className="squares mt-14 h-72" /></div>
    </div>
  </Loading>
)
