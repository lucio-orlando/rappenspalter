import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, type LinkProps, useNavigate, useParams } from '@tanstack/react-router'
import { type DoubleChargeDto, median, type MonthTotals, type NextAction, type OverviewDto, spentIn } from '@rappen/core'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { useKeys } from '../lib/use-keys.ts'
import { meQuery, monthsQuery, overviewQuery, useCategories } from '../lib/queries.ts'
import { chf, chfExact, monthYear, t } from '../strings.ts'
import { Button, cx, Empty, ErrorNote, Hero, ImportFile, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { SquareChart, type SquareColumn } from '../ui/square-chart.tsx'
import { useAction } from '../ui/use-action.ts'
import { Limits } from './limits.tsx'

export function OverviewScreen() {
  const { month } = useParams({ from: '/app/month/$month' })
  const { data: months } = useQuery(monthsQuery)
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...overviewQuery(month), placeholderData: keepPreviousData })
  const navigate = useNavigate()
  const all = months?.months.map((m) => m.month) ?? []
  const index = all.indexOf(month)
  const previous = all[index - 1]
  const next = index >= 0 ? all[index + 1] : undefined
  const go = (to: string | undefined) => to && void navigate({ to: '/month/$month', params: { month: to } })
  useKeys({ ArrowLeft: () => go(previous), ArrowRight: () => go(next) })

  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-8">
        <PeriodSwitch label={monthYear(month)} previous={previous} next={next} link={(m) => ({ to: '/month/$month', params: { month: m } })} say={(m) => t.overview.previous(m)} keys={t.overview.keys} />
        {months?.years.includes(month.slice(0, 4)) && (
          <Link to="/year/$year" params={{ year: month.slice(0, 4) }} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{t.year.link(month.slice(0, 4))}</Link>
        )}
      </div>
      {data ? <Month data={data} fading={isPlaceholderData} /> : <OverviewLoading />}
    </div>
  )
}

/** The arrows of Month, also for the years. An arrow that leads nowhere is only drawn. */
export function PeriodSwitch({ label, previous, next, link, say, keys }: {
  label: string
  previous: string | undefined
  next: string | undefined
  link: (to: string) => LinkProps
  say: (to: string) => string
  keys: string
}) {
  const arrow = (to: string | undefined, path: string) =>
    to ? (
      <Link {...link(to)} aria-label={say(to)} className="grid size-11 place-items-center text-quiet transition-colors hover:text-ink">
        <Arrow path={path} />
      </Link>
    ) : (
      <span aria-hidden className="grid size-11 place-items-center text-rule">
        <Arrow path={path} />
      </span>
    )
  return (
    <div className="-ml-3 flex items-center" title={keys}>
      {arrow(previous, 'M10 2 4 8l6 6')}
      <p className="min-w-[9.500rem] text-center font-semibold" aria-hidden>
        {label}
      </p>
      {arrow(next, 'm6 2 6 6-6 6')}
    </div>
  )
}
const Arrow = ({ path }: { path: string }) => (
  <svg aria-hidden viewBox="0 0 16 16" className="size-4 fill-none stroke-current stroke-2">
    <path d={path} />
  </svg>
)

/** What stands behind the money left in a month. */
const monthFacts = (m: MonthTotals) => [{ label: t.trends.in, amount: m.income }, { label: t.trends.out, amount: spentIn(m) }, { label: t.trends.kept, amount: m.kept }]

function Month({ data, fading }: { data: OverviewDto; fading: boolean }) {
  const { data: me } = useQuery(meQuery)
  const { totals, difference, history, month } = data
  const partner = me?.partnerName ?? ''
  const { mains } = useCategories()
  const invested = mains.find((c) => c.kind === 'INVESTED')
  const s = t.overview
  const before = history.slice(0, -1).slice(-6)
  const usual = before.length >= 3 ? median(before.map((m) => m.kept)) : null
  const short = totals.kept < 0
  const columns: SquareColumn[] = history.map((m) => ({
    month: m.month,
    strong: m.month === month,
    bars: [{ value: m.kept, tone: m.month === month ? 'now' : 'before', label: m.month === month }],
    facts: monthFacts(m),
  }))
  return (
    <div className={cx('transition-opacity duration-150', fading && 'opacity-60')} aria-busy={fading}>
      <ScreenTitle className="mt-4 !text-lead !font-medium !tracking-normal md:mt-6">
        <span className="block text-title font-semibold tracking-tight">{data.inProgress ? (short ? s.shortSoFar : s.keptSoFar) : short ? s.short : s.kept}</span>{' '}
        <Hero amount={Math.abs(totals.kept)} />{' '}
        <span className="block max-w-2xl text-title font-semibold tracking-tight">{data.inProgress ? s.soFar(month) : s.inMonth(month, difference)}</span>
      </ScreenTitle>
      {totals.invested !== 0 && invested && (
        <p className="mt-3"><Link to="/rows" search={{ month, category: invested.id }} className="inline-flex min-h-11 items-center text-lead underline decoration-edge underline-offset-4 hover:decoration-ink">{s.invested(totals.invested, totals.kept)}</Link></p>
      )}
      <Action action={data.action} partner={partner} />
      {data.goal && <p className="mt-6 max-w-xl border-l-4 border-green pl-4"><span className="block text-small text-quiet">{s.goal}</span><span className="font-semibold break-words">{data.goal}</span></p>}
      {data.doubles.length > 0 && <Doubles doubles={data.doubles} />}

      <div className="mt-12 xl:grid xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-x-16">
        <div className="min-w-0">
          <section aria-label={s.chartTitle}>
            <SquareChart columns={columns} label={s.chartTitle} text={s.chartText(history)} usual={usual} links />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-x-6 text-small text-quiet">
              <p>{s.chartTitle}. {usual !== null && usual > 0 && s.usual(usual)}</p>
              <Link to="/trends" className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{t.trends.link}</Link>
            </div>
          </section>
          <Changes data={data} />
          <Spending data={data} />
        </div>
        <aside className="mt-14 border-t border-rule pt-5 text-small text-quiet xl:mt-0 xl:border-t-0 xl:pt-1">
          <p>{data.closed ? s.privateClosed(data.private.mine, data.private.partner ?? 0, partner) : s.privateOpen(data.private.mine, partner)}</p>
          <p className="mt-3">{s.mayHide}</p>
        </aside>
      </div>
    </div>
  )
}

function Action({ action, partner }: { action: NextAction; partner: string }) {
  const label = t.action.button(action)
  const target = {
    import: { to: '/import' },
    review: { to: '/review' },
    'check-in': { to: '/check-in/$month', params: { month: 'month' in action ? action.month : '' } },
    contract: { to: '/bills', hash: 'contracts' },
    suggestion: { to: '/savings', hash: 'ideas' },
    waiting: null,
    none: null,
  }[action.type]
  return (
    <div className="mt-7 flex flex-col items-start gap-x-6 gap-y-3 md:flex-row md:items-center">
      {target && label && (
        <Button asChild kind="primary" className="shrink-0 whitespace-nowrap">
          <Link {...(target as { to: string })}>{label}</Link>
        </Button>
      )}
      <p className="text-quiet">{t.action.text(action, partner)}</p>
    </div>
  )
}

function Doubles({ doubles }: { doubles: DoubleChargeDto[] }) {
  const act = useAction()
  const d = t.overview.double
  const answer = (id: string, value: 'fine' | 'claimed' | null) => () => api.post(`/transactions/${id}/double`, { answer: value })
  return (
    <section aria-label={d.title} className="mt-12 max-w-3xl border-l-4 border-ochre-mark pl-5 md:pl-7">
      <h2 className="text-lead font-semibold tracking-tight">{d.title}</h2>
      <p className="text-quiet">{d.lead}</p>
      <ul className="mt-3">
        {doubles.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-rule py-3">
            <p className="min-w-0 break-words"><span className="font-semibold">{x.merchantName}</span> <span className="block text-quiet">{x.claimed ? d.waiting(x.amount) : d.row(x.amount, x.firstDate, x.date)}</span></p>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {!x.claimed && <Button aria-label={`${d.claim}: ${x.merchantName}`} disabled={act.isPending} onClick={() => act.mutate({ run: answer(x.id, 'claimed'), say: d.saidClaimed(x.merchantName), undo: answer(x.id, null) })}>{d.claim}</Button>}
              <Button kind="quiet" aria-label={`${x.claimed ? d.settled : d.fine}: ${x.merchantName}`} disabled={act.isPending} onClick={() => act.mutate({ run: answer(x.id, 'fine'), say: d.saidFine, undo: answer(x.id, x.claimed ? 'claimed' : null) })}>{x.claimed ? d.settled : d.fine}</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Changes({ data }: { data: OverviewDto }) {
  const { name } = useCategories()
  const s = t.overview
  return (
    <Section title={s.changed} className="!mt-14">
      {data.changes.length === 0 ? (
        <p className="text-quiet">{data.difference === null ? s.tooEarly : s.nothingChanged}</p>
      ) : (
        <ul className="border-t border-rule">
          {data.changes.map((c) => (
            <li key={c.categoryId} className="border-b border-rule">
              <Link to="/rows" search={{ month: data.month, category: c.categoryId }} className="group grid gap-x-6 py-3 md:grid-cols-[14rem_1fr] md:items-baseline">
                <span className="font-semibold">
                  {name(c.categoryId)} <span className={cx('whitespace-nowrap', c.difference > 0 ? 'text-ochre' : 'text-green')}>{t.change.amount(c.difference)}</span>
                </span>
                <span className="text-quiet underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{t.change.reason(c.reason)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

const SHOWN = 7

function Spending({ data }: { data: OverviewDto }) {
  const { name } = useCategories()
  const [open, setOpen] = useState(false)
  const { totals, breakdown, month } = data
  const s = t.overview
  const parts = [
    { key: 'fixed', label: s.fixed, amount: totals.fixed, look: 'bg-ink' },
    { key: 'flexible', label: s.flexible, amount: totals.flexible, look: 'bg-green' },
    { key: 'private', label: s.private, amount: totals.private, look: 'bg-pencil' },
    { key: 'unsorted', label: s.unsorted, amount: totals.unsorted, look: 'bg-ochre-mark' },
  ].filter((p) => p.amount > 0)
  const total = parts.reduce((n, p) => n + p.amount, 0)
  const largest = Math.max(1, ...breakdown.map((b) => Math.max(b.amount, b.usual ?? 0)))
  const rows = open ? breakdown : breakdown.slice(0, SHOWN)
  const [first, second, ...others] = parts
  return (
    <Section title={s.spent} aside={s.spentTotal(total)}>
      <TightLimits data={data} />
      <div aria-hidden className="flex h-8 gap-0.5">
        {parts.map((p) => (
          <div key={p.key} className={cx('transition-[flex-grow] duration-200', p.look)} style={{ flexGrow: p.amount, flexBasis: 0, minWidth: 3 }} />
        ))}
      </div>
      <dl className="mt-2 flex gap-x-0.5">
        {first && <PartLabel {...first} style={{ flexGrow: first.amount, flexBasis: 0 }} />}
        {second && <PartLabel {...second} style={{ flexGrow: total - first!.amount, flexBasis: 0 }} />}
      </dl>
        {others.length > 0 && (
          <dl className="mt-2 flex flex-wrap gap-x-6 text-quiet">
            {others.map((p) => (
              <div key={p.key} className="flex min-h-11 items-center gap-2">
                <dt className="flex items-center gap-2"><span aria-hidden className={cx('size-2.5', p.look)} />{p.key === 'unsorted' ? <Link to="/rows" search={{ month, category: 'none' }} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{p.label}</Link> : p.label}</dt>
                <dd><Money amount={p.amount} /></dd>
              </div>
            ))}
          </dl>
        )}
      <ul className="mt-6 border-t border-rule">
        {rows.map((b) => (
          <li key={b.categoryId} className="border-b border-rule">
            <Link to="/rows" search={{ month, category: b.categoryId }} className="group grid grid-cols-[1fr_auto] items-center gap-x-4 py-2.5 md:grid-cols-[13rem_1fr_6.500rem]">
              <span className="underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{name(b.categoryId)}</span>
              <span aria-hidden className="relative order-last col-span-2 mt-1.5 h-1.5 md:order-none md:col-span-1 md:mt-0">
                <span className="absolute inset-y-0 left-0 bg-pencil" style={{ width: `${(Math.max(0, b.amount) / largest) * 100}%` }} />
                {b.usual !== null && b.usual > 0 && <span className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `calc(${(b.usual / largest) * 100}% - 1px)` }} />}
              </span>
              <span className="text-right">
                <Money amount={b.amount} className="font-medium" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-6">
        <p className="flex items-center gap-2 text-small text-quiet">
          <span aria-hidden className="h-3.5 w-0.5 bg-ink" /> {s.usualTick}
        </p>
        <div className="flex flex-wrap gap-x-6">
          <Limits breakdown={breakdown} />
          {breakdown.length > SHOWN && (
            <Button kind="quiet" onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? s.fewer : s.more(breakdown.length - SHOWN)}
            </Button>
          )}
          <Button kind="quiet" asChild>
            <Link to="/rows" search={{ month }}>
              {s.allRows}
            </Link>
          </Button>
        </div>
      </div>
    </Section>
  )
}

/** Only what is close to its limit or over it. Nothing while there is room. */
function TightLimits({ data: { limits, month } }: { data: OverviewDto }) {
  const { name } = useCategories()
  const l = t.limits
  if (!limits.length) return null
  return (
    <ul aria-label={l.title} className="mb-6 border-l-4 border-ochre-mark pl-4">
      {limits.map((x) => {
        const over = x.spent - x.limit
        return (
          <li key={x.categoryId}>
            <Link to="/rows" search={{ month, category: x.categoryId }} className={cx('inline-flex min-h-11 items-center py-2 leading-snug underline decoration-edge underline-offset-4 hover:decoration-ink', x.state === 'over' && 'font-semibold text-ochre')}>
              {/* Less than a franc over must not read as nothing. */}
              <span>{x.state === 'over' ? l.over(name(x.categoryId), over < 100 ? chfExact(over) : chf(over)) : l.of(name(x.categoryId), x.spent, x.limit)}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

const PartLabel = ({ label, amount, style }: { label: string; amount: number; style: React.CSSProperties }) => (
  <div className="min-w-max" style={style}>
    <dt className="font-semibold">{label}</dt>
    <dd className="text-quiet">
      <Money amount={amount} />
    </dd>
  </div>
)

const OverviewLoading = () => (
  <Loading>
    <Placeholder className="mt-6 h-8 w-40" />
    <Placeholder className="mt-3 h-[calc(var(--text-hero)*0.95)] w-full max-w-lg" />
    <Placeholder className="mt-3 h-8 w-full max-w-md" />
    <Placeholder className="mt-8 h-11 w-64" />
    <div className="squares mt-12 h-[21.500rem] w-full xl:max-w-[calc(100%-21rem)]" />
  </Loading>
)

export function NoData() {
  return (
    <>
      <h1 className="sr-only">{t.app}</h1>
      <Empty title={t.overview.empty.title} body={t.overview.empty.body}>
        <ImportFile />
      </Empty>
    </>
  )
}
