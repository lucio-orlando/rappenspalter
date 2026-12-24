import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type Forecast, type ForecastDto, type GoalDto, predict } from '@rappen/core'
import type { FormEvent } from 'react'
import { api } from '../lib/api.ts'
import { forecastQuery, goalsQuery } from '../lib/queries.ts'
import { chf, monthYear, t } from '../strings.ts'
import { AheadTabs } from '../ui/ahead-tabs.tsx'
import { Button, cx, ErrorNote, Hero, ImportFile, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { Amount, Balance, Salary, usePlan, UsualMonth } from '../ui/plan-fields.tsx'
import { SquareChart, type SquareColumn } from '../ui/square-chart.tsx'
import { useAction } from '../ui/use-action.ts'

const a = t.ahead

export function AheadScreen() {
  const { data, error, refetch } = useQuery(forecastQuery)
  // Only for the names in the months: without them the forecast is still right. Waited for, so that the table does not jump.
  const goals = useQuery(goalsQuery)
  return (
    <>
      <AheadTabs active="forecast" />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : data && !goals.isPending ? <Ahead data={data} goals={goals.data ?? []} /> : <AheadLoading />}
    </>
  )
}

function Ahead({ data, goals }: { data: ForecastDto; goals: GoalDto[] }) {
  const act = useAction()
  const { plan, set, setPerson, mark, changed, readable } = usePlan(data)
  const typedIncome = plan.otherIncome !== null || plan.people.some((p) => p.salary !== null)
  const spending = plan.spending ?? data.usual.spending
  const result = predict(data, plan)
  const missing = plan.people.some((p) => p.salary !== null) ? data.people.filter((p) => plan.people.find((x) => x.id === p.id)?.salary === null).map((p) => p.name) : []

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
          {data.people.map((person) => <Salary key={person.id} person={person} own={plan.people.find((p) => p.id === person.id)!} onChange={(patch) => setPerson(person.id, patch)} onUnreadable={mark(person.id)} />)}
          <Amount label={a.other} hint={a.otherHint} amount={plan.otherIncome} onAmount={(otherIncome) => set({ otherIncome })} onUnreadable={mark('other')} />
          <UsualMonth data={data} plan={plan} set={set} mark={mark} />
          <Balance data={data} plan={plan} set={set} mark={mark} />
          <div>
            <Button type="submit" kind="primary" disabled={!changed || !readable || act.isPending}>{t.common.save}</Button>
            <p className="mt-2 text-small text-quiet">{a.shared}</p>
          </div>
        </form>
        {result && <Details result={result} data={data} goals={goals} />}
      </div>
    </div>
  )
}

function Result({ result, hasBalance, notes }: { result: Forecast; hasBalance: boolean; notes: string[] }) {
  const last = result.months.length - 1
  const columns: SquareColumn[] = result.months.map((m, i) => ({ month: m.month, strong: i === last, bars: [{ value: m.balance, tone: i === last ? 'now' : 'before', label: i === last }], facts: [{ label: hasBalance ? t.trends.balance : t.trends.kept, amount: m.balance }, { label: t.trends.in, amount: m.income }, { label: t.trends.out, amount: m.spending }] }))
  return (
    <>
      <div aria-live="polite" aria-atomic>
        <p className="text-title font-semibold tracking-tight">{hasBalance ? a.have : result.kept < 0 ? a.lose : a.keep}</p>
        <p><Hero amount={hasBalance ? result.end : Math.abs(result.kept)} /></p>
        {hasBalance && <p className="text-title font-semibold tracking-tight">{a.more(result.kept)}</p>}
        {notes.map((note) => <p key={note} className="mt-2 text-quiet">{note}</p>)}
      </div>
      <div className="mt-8">
        <SquareChart columns={columns} label={hasBalance ? a.chart : a.chartKept} text={a.chartText(result.months)} />
        <p className="mt-1 text-small text-quiet">{hasBalance ? a.chart : a.chartKept}.</p>
      </div>
    </>
  )
}

function Details({ result, data, goals }: { result: Forecast; data: ForecastDto; goals: GoalDto[] }) {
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
              {[a.month, a.in, a.out, a.left].map((label, i) => <th key={label} scope="col" className={cx('py-2 font-medium', i === 0 ? 'text-left' : 'pl-2 text-right whitespace-nowrap')}>{label}</th>)}
            </tr>
          </thead>
          <tbody>
            {result.months.map((m) => (
              <tr key={m.month} className="border-b border-rule align-baseline">
                <th scope="row" className="py-2.5 text-left font-normal">
                  {monthYear(m.month)}
                  {billsIn(m.month).map((b, i) => <span key={i} className="block text-small [overflow-wrap:anywhere] text-quiet">{b.name}, {chf(b.amount)}</span>)}
                  {goals.filter((g) => g.month === m.month).map((g) => <span key={g.id} className="block text-small [overflow-wrap:anywhere] text-quiet">{t.goals.inMonth(g.name)}</span>)}
                </th>
                <td className="pl-2 text-right whitespace-nowrap tabular-nums">{t.ahead.bare(m.income)}</td>
                <td className="pl-2 text-right whitespace-nowrap tabular-nums">{t.ahead.bare(m.spending)}</td>
                <td className={cx('pl-2 text-right font-semibold whitespace-nowrap tabular-nums', m.kept < 0 && 'text-ochre')}>{t.ahead.bare(m.kept)}</td>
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
