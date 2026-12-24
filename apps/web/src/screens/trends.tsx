import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { type CategoryTrendDto, lastDay, spentIn, sum, TREND_NOW, type TrendChange, type TrendDto, type TrendsDto } from '@rappen/core'
import { type ReactNode, useState } from 'react'
import { trendQuery, trendsQuery, useCategories } from '../lib/queries.ts'
import { chf, monthYear, t } from '../strings.ts'
import { Button, Choice, cx, Empty, ErrorNote, Hero, ImportFile, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { FlowChart } from '../ui/flow-chart.tsx'
import { type Fact, Spark, SquareChart } from '../ui/square-chart.tsx'
import { SpendingTabs } from '../ui/spending-tabs.tsx'

const f = t.trends
const PERIODS = [6, 12, 24] as const
const SHOWN = 9
const UNDERLINED = 'underline decoration-edge underline-offset-4 group-hover:decoration-ink'

export function TrendsScreen() {
  const { category, months = 12 } = useSearch({ from: '/app/trends' })
  const all = useQuery({ ...trendsQuery(months), placeholderData: keepPreviousData })
  const navigate = useNavigate({ from: '/trends' })
  const available = all.data?.available ?? 0
  // A longer period is offered once it shows more than the one before it.
  const periods = PERIODS.filter((_, i) => i === 0 || available > PERIODS[i - 1]!)
  const period = periods.length > 1 && (
    <Choice label={f.period} hideLabel value={String(months)} options={periods.map((p) => [String(p), f.months(p)] as const)}
      onChange={(p) => void navigate({ search: (old) => ({ ...old, months: Number(p) === 12 ? undefined : Number(p) }), replace: true })} />
  )
  return (
    <div className="max-w-5xl">
      <SpendingTabs active="trends" />
      {all.error ? <ErrorNote error={all.error} onRetry={() => void all.refetch()} />
        : !all.data ? <Waiting />
        : !available ? <><ScreenTitle className="mb-6">{f.title}</ScreenTitle><Empty title={f.empty.title} body={f.empty.body}><ImportFile /></Empty></>
        : category ? <One key={category} id={category} months={months} period={period} />
        : <All data={all.data} months={months} period={period} fading={all.isPlaceholderData} />}
    </div>
  )
}

const Waiting = () => <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-10 h-80" /><Placeholder className="mt-10 h-64" /></Loading>

function All({ data, months, period, fading }: { data: TrendsDto; months: number; period: ReactNode; fading: boolean }) {
  const [order, setOrder] = useState<'changed' | 'largest'>('changed')
  const [open, setOpen] = useState(false)
  const known = data.months.filter((m) => !data.missing.includes(m.month))
  const changed = (c: CategoryTrendDto) => Math.abs(c.change?.difference ?? 0)
  const moved = data.categories.filter(changed)
  // What changed is the news. The rest is one tap away, and comes first while nothing can be compared yet.
  const isNews = order === 'changed' && moved.length > 0
  const sorted = isNews ? [...data.categories].sort((a, b) => changed(b) - changed(a)) : data.categories
  const first = isNews ? Math.min(moved.length, SHOWN) : SHOWN
  return (
    <div className={cx('transition-opacity duration-150', fading && 'opacity-60')} aria-busy={fading}>
      <ScreenTitle>{f.title}</ScreenTitle>
      <p className="mt-1 text-quiet">{f.lead}</p>
      {period && <div className="mt-6">{period}</div>}
      <Section title={f.flow} className="!mt-10">
        <p className="mb-5 max-w-2xl text-quiet">{f.flowHint}</p>
        <FlowChart months={data.months} missing={data.missing} />
        <Table head={[f.in, f.out, f.kept]} rows={known.map((m) => ({ month: m.month, amounts: [m.income, spentIn(m), m.kept] }))} />
      </Section>
      {data.categories.length > 0 && (
        <Section title={f.categories} className="!mt-16">
          <p className="mb-5 max-w-2xl text-quiet">{f.categoriesHint}</p>
          {moved.length > 0 && <Choice label={f.order} hideLabel value={order} options={[['changed', f.changed], ['largest', f.largest]]} onChange={setOrder} />}
          <ul aria-label={f.categories} className="mt-6 grid border-t border-rule min-[34rem]:grid-cols-2 min-[34rem]:gap-4 min-[34rem]:border-t-0 xl:grid-cols-3">
            {(open ? sorted : sorted.slice(0, first)).map((c) => <Card key={c.categoryId} trend={c} known={known.length} months={months} />)}
          </ul>
          {sorted.length > first && <Button kind="quiet" className="mt-4" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.overview.fewer : first === moved.length && isNews ? f.calm(sorted.length - first) : t.overview.more(sorted.length - first)}</Button>}
        </Section>
      )}
      <p className="mt-14 text-small text-quiet">{t.overview.mayHide}</p>
    </div>
  )
}

const period = (months: number) => (months === 12 ? {} : { months })

function Card({ trend, known, months }: { trend: CategoryTrendDto; known: number; months: number }) {
  const { name } = useCategories()
  return (
    <li>
      <Link to="/trends" search={{ ...period(months), category: trend.categoryId }} className="group grid h-full grid-cols-[minmax(0,1fr)_6rem] content-start gap-x-4 border-b border-rule py-3 transition-colors duration-150 min-[34rem]:flex min-[34rem]:flex-col min-[34rem]:rounded-sm min-[34rem]:border min-[34rem]:bg-sheet min-[34rem]:p-5 min-[34rem]:hover:border-ink">
        <span className={cx('font-semibold break-words', UNDERLINED)}>{name(trend.categoryId)}</span>
        <span className="text-quiet">{f.average(Math.round(sum(trend.amounts) / Math.max(1, known)))}</span>
        <Spark amounts={trend.amounts} now={trend.change ? TREND_NOW : 0} className="col-start-2 row-span-3 row-start-1 h-14 self-center min-[34rem]:my-4 min-[34rem]:h-20 min-[34rem]:self-auto" />
        <Change change={trend.change} className="min-[34rem]:mt-auto" />
      </Link>
    </li>
  )
}

function Change({ change, className }: { change: TrendChange | null; className?: string }) {
  const by = change?.difference ?? 0
  return <span className={cx('block', by > 0 ? 'font-medium text-ochre' : by < 0 ? 'font-medium text-green' : 'text-quiet', className)}>{!change ? f.tooEarly : by === 0 ? f.same : f.change(by)}</span>
}

function One({ id, months, period }: { id: string; months: number; period: ReactNode }) {
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...trendQuery(id, months), placeholderData: keepPreviousData })
  const { byId, name } = useCategories()
  if (error) return <><ErrorNote error={error} onRetry={() => void refetch()} /><Button asChild className="mt-6"><Link to="/trends">{f.all}</Link></Button></>
  if (!data) return <Waiting />
  const parent = byId.get(id)?.parentId
  return (
    <div className={cx('transition-opacity duration-150', isPlaceholderData && 'opacity-60')} aria-busy={isPlaceholderData}>
      <Button asChild kind="quiet"><Link to="/trends" search={{ ...(months === 12 ? {} : { months }), ...(parent ? { category: parent } : {}) }}>{parent ? name(parent) : f.all}</Link></Button>
      <Category data={data} months={months} period={period} />
    </div>
  )
}

function Category({ data, months, period: choice }: { data: TrendDto; months: number; period: ReactNode }) {
  const { name, byId } = useCategories()
  const [compare, setCompare] = useState(false)
  const known = data.months.length - data.missing.length
  const total = sum(data.amounts)
  const comparable = data.before.filter((b) => b !== null).length >= 3
  const isCompared = comparable && compare
  const title = name(data.categoryId)
  const last = data.months.length - 1
  const facts = (i: number): Fact[] => [
    { label: f.spent, amount: data.amounts[i]!, ...(isCompared ? { tone: 'now' as const } : {}) },
    ...(isCompared && data.before[i] !== null ? [{ label: f.yearBefore, amount: data.before[i]!, tone: 'before' as const }] : []),
  ]
  const span = data.months.length ? { from: `${data.months[0]}-01`, to: lastDay(data.months[last]!) } : {}
  return (
    <>
      <ScreenTitle className="mt-3 !text-lead !font-medium !tracking-normal">
        <span className="block text-title font-semibold tracking-tight break-words">{title}</span>{' '}
        <Hero amount={Math.round(total / Math.max(1, known))} />{' '}
        <span className="block text-title font-semibold tracking-tight">{f.averageTail}</span>
      </ScreenTitle>
      <p className="mt-3 text-lead text-quiet">{f.total(total, known)}</p>
      <p className="text-lead"><Change change={data.change} /></p>
      <div className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-3">
        {choice}
        {comparable && <Button aria-pressed={compare} className={cx(compare && '!border-ink bg-ink text-paper hover:bg-ink')} onClick={() => setCompare(!compare)}>{f.compare}</Button>}
      </div>
      <Section title={f.monthly} className="!mt-10">
        <SquareChart label={title} onward={(month) => ({ link: { to: '/rows', search: { month, category: data.categoryId, type: 'spending' } }, name: f.whatIn(month) })} usual={data.usual || null} text={data.months.map((m, i) => `${monthYear(m)}: ${facts(i).map((x) => `${x.label} ${chf(x.amount)}`).join(', ')}`).join('. ')}
          columns={data.months.map((month, i) => ({
            month, missing: data.missing.includes(month), facts: facts(i),
            bars: isCompared ? [{ value: data.before[i] ?? 0, tone: 'before' }, { value: data.amounts[i]!, tone: 'now' }] : [{ value: data.amounts[i]!, tone: 'now' }],
          }))} />
        {data.usual > 0 && <p className="mt-1 text-small text-quiet">{f.usual(data.usual)}</p>}
        <Table head={[f.spent, ...(isCompared ? [f.yearBefore] : [])]} rows={data.months.flatMap((month, i) => (data.missing.includes(month) ? [] : [{ month, amounts: [data.amounts[i]!, ...(isCompared ? [data.before[i]!] : [])] }]))} />
      </Section>
      {data.parts.length > 0 && (
        <Section title={t.categories.parts} className="!mt-16">
          <List>
            {data.parts.map((p) => {
              const own = p.categoryId === data.categoryId
              return (
                <Line key={p.categoryId} amounts={p.amounts} name={own ? t.categories.rest : (byId.get(p.categoryId)?.name ?? '')}
                  link={own ? undefined : (inner) => <Link to="/trends" search={{ ...period(months), category: p.categoryId }} className="group block">{inner}</Link>} />
              )
            })}
          </List>
        </Section>
      )}
      {data.shops.length > 0 && (
        <Section title={f.shops} className="!mt-16">
          <List>
            {data.shops.map((s) => (
              <Line key={s.merchantId ?? s.name} amounts={s.amounts} name={s.name} note={s.count > 0 ? f.purchases(s.count, Math.round(sum(s.amounts) / s.count)) : undefined}
                link={s.merchantId ? (inner) => <Link to="/rows" search={{ merchant: s.merchantId!, category: data.categoryId, type: 'spending', ...span }} className="group block">{inner}</Link> : undefined} />
            ))}
          </List>
          <Button asChild kind="quiet" className="mt-2"><Link to="/rows" search={{ category: data.categoryId, type: 'spending', ...span }}>{f.allRows}</Link></Button>
        </Section>
      )}
      <p className="mt-14 text-small text-quiet">{t.overview.mayHide}</p>
    </>
  )
}

const List = ({ children }: { children: ReactNode }) => <ul className="border-t border-rule">{children}</ul>

/** A name, how it went, and what it came to. */
function Line({ name, note, amounts, link }: { name: string; note?: string | undefined; amounts: number[]; link?: ((inner: ReactNode) => ReactNode) | undefined }) {
  const inner = (
    <span className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_16rem_7rem]">
      <span className="min-w-0"><span className={cx('block break-words', link && UNDERLINED)}>{name}</span>{note && <span className="block text-small text-quiet">{note}</span>}</span>
      <Spark amounts={amounts} className="order-last col-span-2 h-8 md:order-none md:col-span-1" />
      <Money amount={sum(amounts)} className="text-right font-medium" />
    </span>
  )
  return <li className="border-b border-rule">{link ? link(inner) : inner}</li>
}

/** The same numbers to read, newest first. */
function Table({ head, rows }: { head: string[]; rows: { month: string; amounts: number[] }[] }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2">
      <Button kind="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? f.hideTable : f.table}</Button>
      {open && (
        <table className="mt-2 w-full max-w-2xl animate-enter">
          <thead><tr className="border-b border-ink text-small text-quiet"><th scope="col" className="py-2 text-left font-medium">{t.ahead.month}</th>{head.map((h) => <th key={h} scope="col" className="py-2 pl-3 text-right font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {rows.toReversed().map((r) => (
              <tr key={r.month} className="border-b border-rule">
                <th scope="row" className="py-1 text-left font-normal"><Link to="/month/$month" params={{ month: r.month }} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{monthYear(r.month)}</Link></th>
                {r.amounts.map((a, i) => <td key={i} className={cx('pl-3 text-right tabular-nums whitespace-nowrap', a < 0 && 'text-ochre')}>{t.ahead.bare(a)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
