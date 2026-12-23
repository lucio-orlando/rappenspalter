import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type Forecast, forecast, type ForecastDto, type PlanInput } from '@rappen/core'
import { type FormEvent, type ReactNode, useState } from 'react'
import { api } from '../lib/api.ts'
import { forecastQuery } from '../lib/queries.ts'
import { chf, monthYear, t } from '../strings.ts'
import { AheadTabs } from '../ui/ahead-tabs.tsx'
import { Button, Choice, cx, ErrorNote, Field, Hero, ImportFile, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { SquareChart, squareValue, type SquareColumn } from '../ui/square-chart.tsx'
import { useAction } from '../ui/use-action.ts'
import { useRows } from '../ui/use-width.ts'

const a = t.ahead
const ROWS = 10

export function AheadScreen() {
  const { data, error, refetch } = useQuery(forecastQuery)
  return (
    <>
      <AheadTabs active="forecast" />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : data ? <Ahead data={data} /> : <AheadLoading />}
    </>
  )
}

const planOf = ({ people, otherIncome, spending, balance }: ForecastDto): PlanInput => ({ people: people.map(({ id, salary, payments }) => ({ id, salary, payments })), otherIncome, spending, balance })

function Ahead({ data }: { data: ForecastDto }) {
  const act = useAction()
  const [plan, setPlan] = useState(() => planOf(data))
  const [unreadable, setUnreadable] = useState<ReadonlySet<string>>(new Set())
  const mark = (field: string) => (isBad: boolean) => setUnreadable((old) => {
    const next = new Set(old)
    if (isBad) next.add(field)
    else next.delete(field)
    return next
  })
  const set = (patch: Partial<PlanInput>) => setPlan((old) => ({ ...old, ...patch }))
  const setPerson = (id: string, patch: Partial<PlanInput['people'][number]>) => setPlan((old) => ({ ...old, people: old.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) }))

  const typedIncome = plan.otherIncome !== null || plan.people.some((p) => p.salary !== null)
  // Either what was entered or what the imports say, never a mix that counts a salary twice.
  const income = typedIncome ? { salaries: plan.people.flatMap((p) => (p.salary === null ? [] : [{ amount: p.salary, payments: p.payments }])), otherIncome: plan.otherIncome ?? 0 }
    : data.usual.income === null ? null : { salaries: [], otherIncome: data.usual.income }
  const spending = plan.spending ?? data.usual.spending
  const result = income && spending !== null ? forecast({ from: data.from, ...income, spending, bills: data.bills, balance: plan.balance ?? 0 }) : null
  const missing = plan.people.some((p) => p.salary !== null) ? data.people.filter((p) => plan.people.find((x) => x.id === p.id)?.salary === null).map((p) => p.name) : []
  const changed = JSON.stringify(plan) !== JSON.stringify(planOf(data))

  const save = (event: FormEvent) => {
    event.preventDefault()
    act.mutate({ run: () => api.put('/forecast', plan), say: a.saved })
  }
  return (
    <div>
      <ScreenTitle>{a.title}</ScreenTitle>
      <p className="text-quiet">{a.lead}</p>
      <div className="mt-8 grid gap-x-16 gap-y-12 lg:grid-rows-[auto_1fr] xl:grid-cols-[24rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <section aria-label={a.result} className="min-w-0 lg:col-start-2">
          {result ? <Result result={result} hasBalance={plan.balance !== null} notes={[...(typedIncome ? [] : [a.fromImports]), ...missing.map(a.missing)]} /> : (
            <div className="squares max-w-2xl px-6 py-14 md:px-10">
              <p className="text-title font-semibold tracking-tight">{spending === null ? a.empty : a.emptySalary}</p>
              <p className="mt-2 max-w-md text-quiet">{a.emptyBody}</p>
              {data.usual.months === 0 && <div className="mt-5"><ImportFile /></div>}
            </div>
          )}
        </section>
        <form onSubmit={save} aria-label={a.form} className="grid grid-cols-1 content-start gap-7 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {data.people.map((person) => {
            const own = plan.people.find((p) => p.id === person.id)!
            return (
              <div key={person.id} className="grid gap-3 border-b border-rule pb-6">
                <Amount label={a.salary(person.name)} amount={own.salary} onAmount={(salary) => setPerson(person.id, { salary })} onUnreadable={mark(person.id)}>
                  {(put) => own.salary === null && person.sources.slice(0, 2).map((s) => (
                    <Button key={`${s.name}${s.amount}`} kind="quiet" className="justify-self-start text-left text-small" onClick={() => put(s.amount)}>{a.use(s.amount, s.name)}</Button>
                  ))}
                </Amount>
                <Choice label={a.payments(person.name)} value={String(own.payments) as '12' | '13'} options={[['12', '12'], ['13', '13']]} onChange={(n) => setPerson(person.id, { payments: n === '13' ? 13 : 12 })} />
              </div>
            )
          })}
          <Amount label={a.other} hint={a.otherHint} amount={plan.otherIncome} onAmount={(otherIncome) => set({ otherIncome })} onUnreadable={mark('other')} />
          <Amount label={a.spending} hint={data.usual.spending === null ? a.spendingNeeded : a.spendingUsual(data.usual.spending, data.usual.months)} amount={plan.spending} onAmount={(next) => set({ spending: next })} onUnreadable={mark('spending')} />
          <Amount label={a.balance} hint={data.balanceDate && plan.balance === data.balance ? a.balanceDate(data.balanceDate) : a.balanceHint} mayBeNegative amount={plan.balance} onAmount={(balance) => set({ balance })} onUnreadable={mark('balance')} />
          <div>
            <Button type="submit" kind="primary" disabled={!changed || unreadable.size > 0 || act.isPending}>{t.common.save}</Button>
            <p className="mt-2 text-small text-quiet">{a.shared}</p>
          </div>
        </form>
        {result && <Details result={result} data={data} />}
      </div>
    </div>
  )
}

/** An amount that may stay empty. What cannot be read counts as empty, and the field says so. */
function Amount({ label, hint, amount, onAmount, onUnreadable, mayBeNegative = false, children }: { label: string; hint?: string; amount: number | null; onAmount: (amount: number | null) => void; onUnreadable: (isBad: boolean) => void; mayBeNegative?: boolean; children?: (put: (amount: number) => void) => ReactNode }) {
  const [isBad, setIsBad] = useState(false)
  const [version, setVersion] = useState(0)
  const report = (next: boolean) => {
    setIsBad(next)
    onUnreadable(next)
  }
  return (
    <>
      <Field label={label} hint={hint} error={isBad ? a.unreadable : null}>
        {(id, note) => (
          <MoneyInput key={version} id={id} aria-describedby={note} aria-invalid={isBad} amount={amount} onAmount={(next, isEmpty) => {
            const usable = next !== null && (mayBeNegative || next >= 0) && Math.abs(next) <= 2_000_000_000
            report(!usable && !isEmpty)
            onAmount(usable ? next : null)
          }} />
        )}
      </Field>
      {children?.((next) => {
        report(false)
        onAmount(next)
        setVersion(version + 1)
      })}
    </>
  )
}

function Result({ result, hasBalance, notes }: { result: Forecast; hasBalance: boolean; notes: string[] }) {
  const rows = useRows(ROWS)
  const last = result.months.length - 1
  const columns: SquareColumn[] = result.months.map((m, i) => ({ month: m.month, strong: i === last, bars: [{ value: m.balance, tone: i === last ? 'now' : 'before', label: i === last }] }))
  return (
    <>
      <div aria-live="polite" aria-atomic>
        <p className="text-title font-semibold tracking-tight">{hasBalance ? a.have : result.kept < 0 ? a.lose : a.keep}</p>
        <p><Hero amount={hasBalance ? result.end : Math.abs(result.kept)} /></p>
        {hasBalance && <p className="text-title font-semibold tracking-tight">{a.more(result.kept)}</p>}
        {notes.map((note) => <p key={note} className="mt-2 text-quiet">{note}</p>)}
      </div>
      <div className="mt-8">
        <SquareChart columns={columns} rows={rows} text={a.chartText(result.months)} />
        <p className="mt-1 text-small text-quiet">{hasBalance ? a.chart : a.chartKept}. {t.overview.square(squareValue(columns, 2, rows))}</p>
      </div>
    </>
  )
}

function Details({ result, data }: { result: Forecast; data: ForecastDto }) {
  const billsIn = (month: string) => data.bills.filter((b) => b.month === month)
  const line = (label: string, amount: number, strong = false) => (
    <tr key={label} className="border-b border-rule">
      <th scope="row" className={cx('py-2.5 text-left', strong ? 'font-semibold' : 'font-normal')}>{label}</th>
      <td className={cx('pl-3 text-right', strong && 'font-semibold', amount < 0 && 'text-ochre')}><Money amount={amount} /></td>
    </tr>
  )
  return (
    <section aria-label={a.details} className="min-w-0 lg:col-start-2">
      <div className="grid gap-x-14 gap-y-8 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <table className="w-full self-start">
          <caption className="border-b border-ink pb-2 text-left font-semibold">{a.year}</caption>
          <tbody>{line(a.comesIn, result.income)}{line(a.goesOut, result.spending)}{line(a.leftOver, result.kept, true)}</tbody>
        </table>
        <table className="w-full self-start">
          <caption className="border-b border-ink pb-2 text-left font-semibold">{a.goesOn}</caption>
          {/* The years after are like this one. */}
          <tbody>{[1, 3, 5].map((years) => line(a.inYears(years), result.end + result.kept * (years - 1)))}</tbody>
        </table>
      </div>
      <p className="mt-3 text-small text-quiet">{a.noGuess}</p>
      <Section title={a.months}>
        <table className="w-full">
          <thead>
            <tr className="border-b border-ink text-small text-quiet">
              {[a.month, a.in, a.out, a.left].map((label, i) => <th key={label} scope="col" className={cx('py-2 font-medium', i === 0 ? 'text-left' : 'pl-2 text-right')}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {result.months.map((m) => (
              <tr key={m.month} className="border-b border-rule align-baseline">
                <th scope="row" className="py-2.5 text-left font-normal">
                  {monthYear(m.month)}
                  {billsIn(m.month).map((b, i) => <span key={i} className="block text-small break-words text-quiet">{b.name}, {chf(b.amount)}</span>)}
                </th>
                <td className="pl-2 text-right tabular-nums">{t.ahead.bare(m.income)}</td>
                <td className="pl-2 text-right tabular-nums">{t.ahead.bare(m.spending)}</td>
                <td className={cx('pl-2 text-right font-semibold tabular-nums', m.kept < 0 && 'text-ochre')}>{t.ahead.bare(m.kept)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-small text-quiet">{a.billsNote} <Link to="/bills" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{a.billsLink}</Link></p>
      </Section>
    </section>
  )
}

const AheadLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-64" />
    <Placeholder className="mt-2 h-6 w-96 max-w-full" />
    <div className="mt-8 grid gap-16 lg:grid-cols-[20rem_1fr]">
      <Placeholder className="hidden h-96 lg:block" />
      <div><Placeholder className="h-9 w-72 max-w-full" /><Placeholder className="mt-3 h-[calc(var(--text-hero)*0.95)] w-80 max-w-full" /><div className="squares mt-14 h-72" /></div>
    </div>
  </Loading>
)
