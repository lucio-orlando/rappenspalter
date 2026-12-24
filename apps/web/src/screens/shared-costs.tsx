import { useQuery } from '@tanstack/react-query'
import { type SharedCostsDto, sum, type Typed } from '@rappen/core'
import { type FormEvent, type ReactNode, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, sharedCostsQuery, useCategories } from '../lib/queries.ts'
import { dayYear, monthYear, t } from '../strings.ts'
import { Button, cx, Empty, ErrorNote, Field, Hero, Input, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { Actions, Dialog } from '../ui/dialog.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { SpendingTabs } from '../ui/spending-tabs.tsx'
import { useAction } from '../ui/use-action.ts'
import { OwnForm, WayForm } from './shared-costs-setup.tsx'

const s = t.shared
/** Months and settlements shown before the rest is asked for. */
const SHOWN = 6
/** Less than half a franc would be written as CHF 0. */
const isEven = (balance: number) => Math.abs(balance) < 50

type Window = 'way' | 'own' | 'settle' | 'stop'

export function SharedCostsScreen() {
  const { data, error, refetch } = useQuery(sharedCostsQuery)
  const [open, setOpen] = useState<Window | null>(null)
  const close = () => setOpen(null)
  const titles = {
    way: { title: data?.rule ? s.changeHow : s.first, lead: s.both },
    own: { title: s.own, lead: s.both },
    settle: { title: s.settle, lead: s.settleLead },
    stop: { title: s.stopAsk, lead: s.stopBody },
  }
  return (
    <div className="max-w-3xl">
      <SpendingTabs active="shared" />
      <ScreenTitle>{s.title}</ScreenTitle>
      {error ? (
        <div className="mt-8"><ErrorNote error={error} onRetry={() => void refetch()} /></div>
      ) : !data ? (
        <Loading><Placeholder className="mt-8 h-64" /></Loading>
      ) : !data.rule ? (
        <div className="mt-8">
          <Empty title={s.offTitle} body={s.offBody}><Button kind="primary" onClick={() => setOpen('way')}>{s.choose}</Button></Empty>
        </div>
      ) : (
        <Shared data={data} rule={data.rule} open={setOpen} />
      )}
      {/* Here, so that a window stays while sharing goes on or off. */}
      <Dialog open={open !== null} onClose={close} title={open ? titles[open].title : ''} lead={open && titles[open].lead}>
        {data && open === 'way' && <WayForm data={data} onDone={close} />}
        {data && open === 'own' && <OwnForm data={data} onDone={close} />}
        {data && open === 'settle' && <SettleForm data={data} onDone={close} />}
        {open === 'stop' && <StopForm onDone={close} />}
      </Dialog>
    </div>
  )
}

function Shared({ data, rule, open }: { data: SharedCostsDto; rule: NonNullable<SharedCostsDto['rule']>; open: (window: Window) => void }) {
  const partner = useQuery(meQuery).data?.partnerName ?? ''
  const { byId } = useCategories()
  const act = useAction()
  const { balance } = data
  const since = data.since ?? rule.from
  const joint = data.months.some((m) => m.joint !== 0)
  const own = data.eachOwn.flatMap((id) => byId.get(id)?.name ?? [])
  const remove = ({ id, date, amount, byMe }: SharedCostsDto['settled'][number]) =>
    act.mutate({ run: () => api.delete(`/shared-costs/settled/${id}`), say: s.removed, undo: () => api.post('/shared-costs/settled', { date, amount, byMe }) })
  return (
    <>
      {/* The one sentence, larger than anything else here. */}
      <p data-testid="between" className="mt-10">
        {isEven(balance) ? <span className="block text-[2.500rem] leading-tight font-semibold tracking-tight md:text-[3.500rem]">{s.even}</span> : (
          <>
            <span className="block text-title font-semibold tracking-tight break-words">{balance > 0 ? s.theyOwe(partner) : s.youOwe(partner)}</span>
            <Hero amount={Math.abs(balance)} />
          </>
        )}
      </p>
      {!isEven(balance) && <Button kind="primary" className="mt-5 !px-8" onClick={() => open('settle')}>{balance > 0 ? s.theyPaid(partner) : s.iPaid(partner)}</Button>}
      {!isEven(balance) && <HowMuch data={data} />}

      <Section title={s.paid} className="!mt-14">
        {data.months.length === 0 ? <p className="text-quiet">{s.none(dayYear(since))}</p> : (
          <Folded items={[...data.months].reverse()} as="div" className="grid gap-x-12 gap-y-8 md:grid-cols-2">
            {(m) => (
              <table key={m.month} className="w-full self-start">
                <caption className="border-b border-ink pb-1 text-left font-semibold">{monthYear(m.month)}</caption>
                <tbody>
                  {([[s.you, m.me], [partner, m.partner], ...(joint ? [[s.joint, m.joint]] : [])] as [string, number][]).map(([name, amount]) => (
                    <tr key={name} className="border-b border-rule">
                      <th scope="row" className="py-2.5 pr-4 text-left font-normal break-words">{name}</th>
                      <td className="py-2.5 text-right"><Money amount={amount} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Folded>
        )}
        <p className="mt-4 max-w-xl text-small text-quiet">{s.notIn}</p>
      </Section>

      {data.settled.length > 0 && (
        <Section title={s.settled}>
          <Folded items={data.settled} as="ul" className="border-t border-ink">
            {(one) => (
              <li key={one.id} className="flex flex-wrap items-center justify-between gap-x-6 border-b border-rule py-3">
                <div className="min-w-0">
                  <p className="break-words">{one.byMe ? s.youPaid(partner, one.amount) : s.paidYou(partner, one.amount)}</p>
                  <p className="text-small text-quiet">{dayYear(one.date)}</p>
                </div>
                <Button kind="quiet" aria-label={s.removeFrom(dayYear(one.date), one.amount)} disabled={act.isPending} onClick={() => remove(one)}>{t.common.remove}</Button>
              </li>
            )}
          </Folded>
        </Section>
      )}

      <Section title={s.how}>
        <p>{rule.way === 'half' ? s.half(dayYear(rule.from)) : s.bySalary(dayYear(rule.from), rule.myPercent, partner, 100 - rule.myPercent)}</p>
        {since < rule.from && <p className="text-quiet">{s.since(dayYear(since))}</p>}
        <Button className="mt-4" aria-label={s.changeHow} onClick={() => open('way')}>{s.change}</Button>
      </Section>
      <Section title={s.own}>
        <p className="break-words">{own.length ? own.join(', ') : s.ownNone}</p>
        <Button className="mt-4" aria-label={s.ownChange} onClick={() => open('own')}>{s.change}</Button>
      </Section>
      <Button kind="quiet" className="mt-14" onClick={() => open('stop')}>{s.stop}</Button>
    </>
  )
}

/** What the balance is made of, for whoever wants to check it. A line counts for the one who gets money, or against. */
function HowMuch({ data: { balance, owed, settled } }: { data: SharedCostsDto }) {
  const side = Math.sign(balance)
  const back = sum(settled.map((one) => (one.byMe ? one.amount : -one.amount)))
  const lines = [[s.ofShared, owed.shared], [s.ofOnly, owed.only], [s.ofSettled, back]].filter(([, amount]) => amount !== 0) as [string, number][]
  return (
    <details className="mt-3">
      <summary className="flex min-h-11 w-fit cursor-pointer items-center font-medium text-quiet underline decoration-edge underline-offset-4 hover:text-ink">{s.howMuch(Math.abs(balance))}</summary>
      <dl className="mt-1 max-w-xl">
        {[...lines, null].map((line) => (
          <div key={line?.[0] ?? 'all'} className={cx('flex items-baseline justify-between gap-6 py-2', line ? 'border-b border-rule' : 'font-semibold')}>
            <dt>{line?.[0] ?? (balance > 0 ? s.stillTheirs : s.stillMine)}</dt>
            <dd><Money amount={line ? line[1] * side : Math.abs(balance)} exact /></dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

/** The first few, and the rest when asked for. */
function Folded<T>({ items, as: Tag, className, children }: { items: T[]; as: 'div' | 'ul'; className: string; children: (item: T) => ReactNode }) {
  const [all, setAll] = useState(false)
  return (
    <>
      <Tag className={className}>{(all ? items : items.slice(0, SHOWN)).map(children)}</Tag>
      {items.length > SHOWN && <Button kind="quiet" className="mt-2" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.overview.fewer : t.tags.showAll(items.length)}</Button>}
    </>
  )
}

/** Money that changed hands, filled in with what makes the two even. Which way it went follows from the sum. */
function SettleForm({ data, onDone }: { data: SharedCostsDto; onDone: () => void }) {
  const me = useQuery(meQuery).data!
  const act = useAction()
  const [balance, setBalance] = useState(data.balance)
  const [changed, setChanged] = useState(false)
  const [amount, setAmount] = useState<Typed>(Math.abs(balance))
  const [date, setDate] = useState(me.today)
  // Somebody entered something meanwhile. What this window saved itself is no news.
  if (data.balance !== balance && (act.isIdle || act.isError)) {
    setBalance(data.balance)
    setAmount(isEven(data.balance) ? null : Math.abs(data.balance))
    setChanged(true)
  }
  const since = data.since ?? me.today
  const badAmount = amount !== null && !(typeof amount === 'number' && amount >= 1)
  const badDay = !(date >= since && date <= me.today)
  const byMe = balance < 0
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (amount === null || badAmount || badDay) return
    act.mutate({
      run: () => api.post<{ id: string }>('/shared-costs/settled', { amount, byMe, date, balance }),
      say: s.noted,
      undo: ({ id }) => api.delete(`/shared-costs/settled/${id}`),
    }, { onSuccess: onDone })
  }
  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-5">
      <p role="status" className={changed ? 'bg-ochre-soft px-4 py-3' : 'sr-only'}>{changed && s.changedMeanwhile(isEven(balance))}</p>
      <Field label={byMe ? s.amountTo(me.partnerName) : s.amountFrom(me.partnerName)} error={badAmount ? s.badAmount : null}>
        {(id, note) => <MoneyInput key={balance} id={id} aria-describedby={note} aria-invalid={badAmount} amount={isEven(balance) ? null : Math.abs(balance)} onAmount={setAmount} />}
      </Field>
      <Field label={s.day} error={badDay ? s.badSettled(dayYear(since)) : null}>
        {(id, note) => <Input id={id} type="date" min={since} max={me.today} aria-describedby={note} aria-invalid={badDay} value={date} onChange={(e) => setDate(e.target.value)} />}
      </Field>
      <Actions onCancel={onDone} disabled={amount === null || badAmount || badDay || act.isPending} />
    </form>
  )
}

/** The question before it: what is deleted here does not come back, so there is no Undo. */
function StopForm({ onDone }: { onDone: () => void }) {
  const act = useAction()
  return (
    <div className="flex flex-wrap justify-end gap-3">
      <Button onClick={onDone}>{t.common.cancel}</Button>
      <Button kind="danger" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.delete('/shared-costs/rule'), say: s.stopped }, { onSuccess: onDone })}>{s.stopIt}</Button>
    </div>
  )
}
