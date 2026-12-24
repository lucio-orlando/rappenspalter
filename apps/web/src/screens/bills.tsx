import { useQuery } from '@tanstack/react-query'
import { type BillsDto, cancelBy, type ContractDto, isPlainDate, type SeriesDto, type WorthAnswer } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { billsQuery, meQuery } from '../lib/queries.ts'
import { chf, day, monthYear, t } from '../strings.ts'
import { Button, cx, ErrorNote, Field, Hero, ImportFile, Input, Loading, messageFor, Money, Placeholder, ScreenTitle, Section, Select } from '../ui/basics.tsx'
import { LetterDialog } from './letter.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { SquareChart } from '../ui/square-chart.tsx'
import { useAction } from '../ui/use-action.ts'

const b = t.bills
const per = (s: SeriesDto) => (s.amountKind === 'fixed' ? b.each(s.typicalAmount, s.interval) : b.about(s.typicalAmount, s.interval))

export function BillsScreen() {
  const { data, error, refetch } = useQuery(billsQuery)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data) return <BillsLoading />
  const found = data.series.filter((s) => !s.confirmed)
  const confirmed = data.series.filter((s) => s.confirmed).sort((x, y) => y.yearlyCost - x.yearlyCost)
  const subscriptions = confirmed.filter((s) => s.worth)
  const others = confirmed.filter((s) => !s.worth)
  const { monthly, startBalance } = data.reserve
  return (
    <div className="max-w-4xl">
      <ScreenTitle>
        {monthly > 0 ? (
          <>
            <span className="block">{b.reserve}</span>{' '}
            <Hero amount={monthly} />{' '}
            <span className="block max-w-2xl">{b.reserveBody(startBalance)}</span>
          </>
        ) : data.series.length ? b.noReserve : b.empty.title}
      </ScreenTitle>
      <p className="mt-3 max-w-xl text-quiet">{monthly > 0 ? b.reserveWhy : data.series.length ? b.noReserveBody : b.empty.body}</p>
      {data.series.length === 0 && <div className="mt-6"><ImportFile /></div>}
      {found.length > 0 && <Found series={found} />}
      {monthly > 0 && <Timeline timeline={data.timeline} />}
      {subscriptions.length > 0 && (
        <Section title={b.subscriptions} aside={b.subscriptionsTotal(subscriptions.reduce((n, s) => n + (s.possiblyEnded ? 0 : s.yearlyCost), 0))}>
          <BillList series={subscriptions} />
        </Section>
      )}
      <Contracts contracts={data.contracts} series={confirmed} />
      {others.length > 0 && (
        <Section title={b.regular} aside={b.subscriptionsTotal(others.reduce((n, s) => n + (s.possiblyEnded ? 0 : s.yearlyCost), 0))}>
          <BillList series={others} />
        </Section>
      )}
    </div>
  )
}

const decide = (key: string, decision: 'confirm' | 'dismiss' | 'reset') => () => api.post('/bills/decision', { key, decision })

function Found({ series }: { series: SeriesDto[] }) {
  const act = useAction()
  return (
    <section aria-label={b.found} className="mt-12 border-l-4 border-ochre-mark pl-5 md:pl-7">
      <h2 className="text-lead font-semibold tracking-tight">{b.found}</h2>
      <p className="text-quiet">{b.foundLead}</p>
      <ul className="mt-3">
        {series.map((s) => (
          <li key={s.key} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule py-3">
            <p><span className="font-semibold">{s.merchantName}</span> <span className="block text-quiet md:inline">{per(s)}</span></p>
            <div className="flex gap-6">
              <Button aria-label={`${b.yes}: ${s.merchantName}`} disabled={act.isPending} onClick={() => act.mutate({ run: decide(s.key, 'confirm'), say: b.confirmed(s.merchantName), undo: decide(s.key, 'reset') })}>{b.yes}</Button>
              <Button kind="quiet" aria-label={`${b.no}: ${s.merchantName}`} disabled={act.isPending} onClick={() => act.mutate({ run: decide(s.key, 'dismiss'), say: b.dismissed(s.merchantName), undo: decide(s.key, 'reset') })}>{b.no}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Timeline({ timeline }: { timeline: BillsDto['timeline'] }) {
  const landing = timeline.filter((m) => m.bills.length > 0)
  return (
    <Section title={b.timeline}>
      <SquareChart columns={timeline.map((m) => ({ month: m.month, strong: m.total > 0, bars: [{ value: m.total, tone: 'mark', label: m.total > 0 }], facts: [{ label: t.nav.bills, amount: m.total }] }))} label={b.timeline} text={b.timelineText(landing.flatMap((m) => m.bills))} start={Math.max(0, timeline.findIndex((m) => m.total > 0))} />
      <ul className="mt-5 grid gap-x-12 md:grid-cols-2">
        {landing.map((m) => (
          <li key={m.month} className="border-t border-rule py-3">
            <p className="font-semibold">{monthYear(m.month)}</p>
            {m.bills.map((bill) => (
              <p key={bill.name} className="flex justify-between gap-4 text-quiet"><span>{bill.name} <span className="text-small">{t.common.around(day(bill.date))}</span></span><Money amount={bill.amount} /></p>
            ))}
          </li>
        ))}
      </ul>
    </Section>
  )
}

function BillList({ series }: { series: SeriesDto[] }) {
  const [tidying, setTidying] = useState(false)
  return (
    <>
      <ul className="border-t border-rule">{series.map((s) => <Bill key={s.key} series={s} tidying={tidying} />)}</ul>
      <Button kind="quiet" className="mt-1" aria-pressed={tidying} onClick={() => setTidying(!tidying)}>{tidying ? b.tidyDone : b.tidy}</Button>
    </>
  )
}

function Bill({ series: s, tidying }: { series: SeriesDto; tidying: boolean }) {
  const act = useAction()
  const asks = s.worth !== null && !s.possiblyEnded
  return (
    <li className="grid grid-cols-[1fr_auto] items-start gap-x-6 border-b border-rule py-3 md:grid-cols-[1fr_17rem_6rem]">
      <div className={cx('min-w-0', !asks && 'md:col-span-2')}>
        <p className={cx('font-semibold', s.possiblyEnded && 'text-quiet')}>{s.merchantName}</p>
        <p className="text-small text-quiet">{per(s)}. {s.possiblyEnded ? b.ended(s.lastDate) : b.next(s.nextDate)}.</p>
        {s.priceIncrease && <p className="text-small text-ochre">{b.increase(s.priceIncrease.from, s.priceIncrease.to, s.priceIncrease.date)}.</p>}
      </div>
      {asks && <div className="order-last col-span-2 md:order-none md:col-span-1"><Worth series={s} /></div>}
      <div className="text-right">
        <p><Money amount={s.yearlyCost} className={s.possiblyEnded ? 'text-quiet line-through' : 'font-medium'} /></p>
        {tidying && <button type="button" aria-label={`${b.notABill}: ${s.merchantName}`} disabled={act.isPending} className="-mr-2 inline-flex min-h-11 items-start px-2 text-small text-quiet underline decoration-transparent underline-offset-4 hover:text-ink hover:decoration-edge" onClick={() => act.mutate({ run: decide(s.key, 'dismiss'), say: b.dismissed(s.merchantName), undo: decide(s.key, 'confirm') })}>{b.notABill}</button>}
      </div>
    </li>
  )
}

function Worth({ series }: { series: SeriesDto }) {
  const { data: me } = useQuery(meQuery)
  const act = useAction()
  const [changing, setChanging] = useState(false)
  const worth = series.worth!
  const partner = me?.partnerName ?? ''
  if (worth.mine !== null && !changing) {
    return (
      <p className="text-small text-quiet">
        {worth.partner === null ? b.worthMine(b.answers[worth.mine]) : b.worthBoth(b.answers[worth.mine], partner, b.answers[worth.partner])}.{' '}
        <button type="button" className="min-h-11 underline decoration-edge underline-offset-4 hover:text-ink" aria-label={`${b.changeAnswer}: ${series.merchantName}`} onClick={() => setChanging(true)}>{b.changeAnswer}</button>
      </p>
    )
  }
  return (
    <div role="group" aria-label={`${series.merchantName}: ${b.worth}`} className="flex flex-wrap items-center gap-x-3">
      <p className="text-small text-quiet">{b.worth}</p>
      <div className="flex">
        {b.answers.map((answer, score) => (
          <button key={answer} type="button" disabled={act.isPending} className="min-h-11 min-w-11 px-2.5 font-medium underline decoration-edge underline-offset-4 hover:decoration-ink" onClick={() => act.mutate({ run: () => api.post('/bills/worth', { key: series.key, score: score as WorthAnswer }) }, { onSuccess: () => setChanging(false) })}>{answer}</button>
        ))}
      </div>
    </div>
  )
}

function Contracts({ contracts, series }: { contracts: ContractDto[]; series: SeriesDto[] }) {
  const [editing, setEditing] = useState<ContractDto | 'new' | null>(null)
  const [writing, setWriting] = useState<ContractDto | null>(null)
  const act = useAction()
  const words = (c: ContractDto) => {
    switch (c.state.state) {
      case 'open': return b.cancelBy(c.state.cancelBy, c.endDate)
      case 'too-late': return b.tooLate(c.endDate)
      case 'waiting': return b.waiting(c.state.expected)
      case 'still-charged': return b.charged(c.state.date)
      case 'ended': return b.over
    }
  }
  return (
    <Section title={b.contracts} className="scroll-mt-8">
      <div id="contracts">
        {contracts.length === 0 && <p className="text-quiet">{b.noContracts}</p>}
        {contracts.length > 0 && (
          <ul className="border-t border-rule">
            {contracts.map((c) => {
              const soon = (c.state.state === 'open' && c.state.reminder !== null) || c.state.state === 'still-charged'
              return (
                <li key={c.id} className="border-b border-rule py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                    <p className="font-semibold">{c.name}</p>
                    {c.yearlyCost !== null && <p className="text-quiet">{b.subscriptionsTotal(c.yearlyCost)}</p>}
                  </div>
                  <p className={cx('text-lead', soon && 'text-ochre')}>{words(c)}. {c.state.state === 'open' && c.state.reminder !== null && <span className="whitespace-nowrap">{b.daysLeft(c.state.daysLeft)}.</span>}</p>
                  <div className="flex flex-wrap gap-x-7">
                    {c.state.state === 'open' && <Button kind="quiet" aria-label={`${b.letter}: ${c.name}`} onClick={() => setWriting(c)}>{b.letter}</Button>}
                    <Button kind="quiet" aria-label={`${c.cancelledOn ? b.unmark : b.markCancelled}: ${c.name}`} disabled={act.isPending} onClick={() => act.mutate({ run: () => api.post(`/bills/contracts/${c.id}/cancelled`, { cancelled: !c.cancelledOn }) })}>{c.cancelledOn ? b.unmark : b.markCancelled}</Button>
                    <Button kind="quiet" aria-label={`${b.edit}: ${c.name}`} onClick={() => setEditing(c)}>{b.edit}</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <Button className="mt-4" onClick={() => setEditing('new')}>{b.addContract}</Button>
      </div>
      <LetterDialog contract={writing} onClose={() => setWriting(null)} />
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? b.addContract : b.editTitle}>
        {editing && <ContractForm contract={editing === 'new' ? null : editing} series={series} onDone={() => setEditing(null)} />}
      </Dialog>
    </Section>
  )
}

function ContractForm({ contract, series, onDone }: { contract: ContractDto | null; series: SeriesDto[]; onDone: () => void }) {
  const act = useAction()
  const [name, setName] = useState(contract?.name ?? '')
  const [endDate, setEndDate] = useState(contract?.endDate ?? '')
  const [notice, setNotice] = useState(String(contract?.noticeValue ?? 3))
  const [noticeUnit, setNoticeUnit] = useState<'days' | 'months'>(contract?.noticeUnit ?? 'months')
  const [seriesKey, setSeriesKey] = useState(contract?.seriesKey ?? '')
  const noticeValue = /^\d{1,3}$/.test(notice) ? Number(notice) : null
  const complete = name.trim() !== '' && isPlainDate(endDate) && noticeValue !== null
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const body = { name, endDate, noticeValue, noticeUnit, seriesKey: seriesKey || null }
    act.mutate({ run: () => (contract ? api.put(`/bills/contracts/${contract.id}`, body) : api.post('/bills/contracts', body)), say: b.saved }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-5">
      <Field label={b.name}>{(id) => <Input id={id} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label={b.renews}>{(id) => <Input id={id} type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />}</Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label={b.notice}>{(id) => <Input id={id} inputMode="numeric" required value={notice} onChange={(e) => setNotice(e.target.value)} />}</Field>
        <Field label={b.noticeUnit}>{(id) => <Select id={id} value={noticeUnit} onChange={(e) => setNoticeUnit(e.target.value as 'days' | 'months')}><option value="days">{b.days}</option><option value="months">{b.months}</option></Select>}</Field>
      </div>
      <Field label={b.linked}>
        {(id) => (
          <Select id={id} value={seriesKey} onChange={(e) => setSeriesKey(e.target.value)}>
            <option value="">{b.notLinked}</option>
            {series.map((s) => <option key={s.key} value={s.key}>{`${s.merchantName}, ${chf(s.yearlyCost)} ${b.aYear}`}</option>)}
          </Select>
        )}
      </Field>
      <div aria-live="polite" className="min-h-14">
        {complete && <><p className="text-lead font-semibold">{b.deadlinePreview(cancelBy({ endDate, noticeValue: noticeValue!, noticeUnit }))}</p><p className="text-small text-quiet">{b.delivery}</p></>}
      </div>
      {act.isError && <p role="alert" className="text-red">{messageFor(act.error)}</p>}
      <div className="flex flex-wrap justify-end gap-3">
        {contract && <Button kind="danger" className="mr-auto" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.delete(`/bills/contracts/${contract.id}`), say: b.removed }, { onSuccess: onDone })}>{t.common.remove}</Button>}
        <Button onClick={onDone}>{t.common.cancel}</Button>
        <Button kind="primary" type="submit" disabled={!complete || act.isPending}>{t.common.save}</Button>
      </div>
    </form>
  )
}

const BillsLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-40" />
    <Placeholder className="mt-3 h-[calc(var(--text-hero)*0.95)] w-80 max-w-full" />
    <Placeholder className="mt-3 h-9 w-[30rem] max-w-full" />
    <Placeholder className="mt-16 h-7 w-52" />
    <div className="squares mt-4 h-56 max-w-4xl" />
  </Loading>
)
