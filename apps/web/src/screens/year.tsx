import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { monthsUpTo, type YearDto } from '@rappen/core'
import { useId } from 'react'
import { monthsQuery, useCategories, yearQuery } from '../lib/queries.ts'
import { useKeys } from '../lib/use-keys.ts'
import { monthName, t } from '../strings.ts'
import { cx, Empty, ErrorNote, Hero, ImportFile, Loading, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { FlowChart } from '../ui/flow-chart.tsx'
import { SortFirst } from '../ui/sort-again.tsx'
import { PeriodSwitch } from './overview.tsx'

export function YearScreen() {
  const { year } = useParams({ from: '/app/year/$year' })
  const { data: months } = useQuery(monthsQuery)
  const years = months?.years ?? []
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...yearQuery(year), enabled: years.length > 0, placeholderData: keepPreviousData })
  const navigate = useNavigate()
  const index = years.indexOf(year)
  const previous = years[index - 1]
  const next = index >= 0 ? years[index + 1] : undefined
  const link = (to: string) => ({ to: '/year/$year' as const, params: { year: to } })
  const go = (to: string | undefined) => to && void navigate(link(to))
  useKeys({ ArrowLeft: () => go(previous), ArrowRight: () => go(next) })

  if (months && !years.length) {
    return (
      <>
        <h1 className="sr-only">{t.year.title}</h1>
        <Empty title={t.year.empty.title} body={t.year.empty.body}><ImportFile /></Empty>
      </>
    )
  }
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  return (
    <div className="max-w-4xl">
      <PeriodSwitch label={year} previous={previous} next={next} link={link} say={t.year.go} keys={t.year.keys} />
      {data ? (
        <Year data={data} fading={isPlaceholderData} />
      ) : (
        <Loading>
          <Placeholder className="mt-6 h-[calc(var(--text-hero)*1.6)] w-full max-w-lg" />
          <Placeholder className="mt-12 h-72 w-full" />
        </Loading>
      )}
    </div>
  )
}

function Year({ data, fading }: { data: YearDto; fading: boolean }) {
  const y = t.year
  const { kept } = data.totals
  const short = kept < 0
  return (
    <div className={cx('transition-opacity duration-150', fading && 'opacity-60')} aria-busy={fading}>
      <ScreenTitle className="mt-6 md:mt-10">
        <span className="block">{short ? y.short(data.running) : y.kept}</span>{' '}
        <Hero amount={Math.abs(kept)} />{' '}
        <span className="block max-w-2xl">{(short ? y.shortTail : y.keptTail)(data.year, data.running)}</span>
      </ScreenTitle>
      {!data.complete && <p className="mt-3 text-quiet">{y.counted(data.months.length)}</p>}
      <Months data={data} />
      <Changes data={data} />
      <Worth data={data} />
      <Saved data={data} />
      <Tags data={data} />
      <p className="mt-14 text-small text-quiet">{t.overview.mayHide}</p>
    </div>
  )
}

const ACROSS = 10
const DOWN = 3

const STEPS = [2500, 5000, 10_000, 20_000, 25_000, 50_000, 100_000, 200_000, 250_000, 500_000, 1_000_000, 2_000_000, 5_000_000, 10_000_000, 25_000_000, 100_000_000]
/** How much one square stands for, so that the best month still fits. */
const squareValue = (amounts: number[]) => STEPS.find((step) => Math.max(0, ...amounts) / step <= ACROSS * DOWN) ?? STEPS.at(-1)!

/** Squares filled one by one from the bottom, like counting in a school notebook. The last one only as far as it is used. */
function squares(total: number): string {
  let path = ''
  for (let i = 0; i < Math.min(ACROSS * DOWN, Math.ceil(total - 0.08)); i++) {
    const height = 9 * Math.min(1, total - i)
    path += `M${(i % ACROSS) * 10 + 1} ${((DOWN - Math.floor(i / ACROSS)) * 10 - height).toFixed(1)}h9v${height.toFixed(1)}h-9z`
  }
  return path
}

/** All twelve, so that a month has its place. One square means the same in each of them. */
function Months({ data: { year, months } }: { data: YearDto }) {
  const id = useId()
  const square = squareValue(months.map((m) => Math.abs(m.kept)))
  const paper = (kept: number | undefined) => (
    <svg aria-hidden viewBox={`0 0 ${ACROSS * 10 + 1} ${DOWN * 10 + 1}`} className="my-2 block w-full">
      <path
        d={`${Array.from({ length: ACROSS + 1 }, (_, i) => `M${i * 10 + 0.5} 0v${DOWN * 10 + 1}`).join('')}${Array.from({ length: DOWN + 1 }, (_, i) => `M0 ${i * 10 + 0.5}h${ACROSS * 10 + 1}`).join('')}`}
        className="fill-none stroke-square"
      />
      {kept !== undefined && <path d={squares(Math.abs(kept) / square)} className={kept < 0 ? 'fill-ochre-mark' : 'fill-green'} />}
    </svg>
  )
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="sr-only">{t.year.months}</h2>
      <ul aria-labelledby={id} className="grid grid-cols-2 gap-3 min-[30rem]:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {monthsUpTo(`${year}-12`, 12).map((month) => {
          const found = months.find((m) => m.month === month)
          return (
            <li key={month}>
              {found ? (
                <Link to="/month/$month" params={{ month }} className="block h-full rounded-sm border border-rule bg-sheet p-3 transition-colors duration-150 hover:border-ink">
                  <span className="block text-small text-quiet">{monthName(month)}</span>
                  {paper(found.kept)}
                  <Money amount={found.kept} className={cx('font-semibold', found.kept < 0 && 'text-ochre')} />
                </Link>
              ) : (
                <div className="h-full rounded-sm border border-dashed border-rule p-3">
                  <span className="block text-small text-quiet">{monthName(month)}</span>
                  {paper(undefined)}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-small text-quiet">{t.overview.square(square)}</p>
    </section>
  )
}

function Changes({ data: { year, changes } }: { data: YearDto }) {
  const { name } = useCategories()
  const y = t.year
  const before = String(Number(year) - 1)
  return (
    <Section title={t.overview.changed} className="!mt-16">
      {!changes ? (
        <p className="text-quiet">{y.nothingToCompare}</p>
      ) : changes.changes.length === 0 ? (
        <p className="text-quiet">{y.nothingChanged(before)}</p>
      ) : (
        <>
          <p className="mb-4 text-quiet">{y.compared(changes.months, before)}</p>
          <ul className="border-t border-rule">
            {changes.changes.map((c) => (
              <li key={c.categoryId} className="grid gap-x-6 border-b border-rule py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-baseline">
                <span className="font-semibold">
                  {name(c.categoryId)} <span className={cx('whitespace-nowrap', c.difference > 0 ? 'text-ochre' : 'text-green')}>{t.change.amount(c.difference)}</span>
                </span>
                <span className="text-quiet">{y.was(c.actual, before, c.before)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {changes !== null && changes.unsorted > 0 && <p className="mt-4 text-quiet">{y.unsorted(changes.unsorted)}</p>}
    </Section>
  )
}

function Worth({ data: { worth } }: { data: YearDto }) {
  const y = t.year
  return (
    <Section title={y.worth} aside={worth.length > 0 && y.worthAside} className="!mt-16">
      {worth.length === 0 ? (
        <p className="text-quiet">{y.worthNone}</p>
      ) : (
        <ul className="border-t border-rule">
          {worth.map((w, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 border-b border-rule py-3">
              <span className="min-w-0 font-semibold break-words">{w.merchantName}</span>
              <Money amount={w.spent} className="text-right" />
              <span className={cx('col-span-2', w.verdict === 'cut' ? 'text-ochre' : w.verdict === 'keep' ? 'text-green' : 'text-quiet')}>{t.checkIn.verdict[w.verdict]}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/** What was kept, and what experiments have proven. The second is never added to the first. */
function Saved({ data }: { data: YearDto }) {
  const { year, totals, proven, sortFirst } = data
  const y = t.year
  const line = 'flex flex-wrap justify-between gap-x-6 border-b border-rule py-2.5'
  return (
    <Section title={y.saved} className="!mt-16">
      <div className="mt-6 mb-8"><FlowChart months={data.months} /></div>
      <dl className="max-w-md border-t border-rule">
        <div className={line}><dt>{y.cameIn}</dt><dd><Money amount={totals.income} /></dd></div>
        <div className={line}><dt>{y.wentOut}</dt><dd><Money amount={totals.spending} /></dd></div>
        <div className={cx(line, 'text-lead font-semibold')}><dt>{totals.kept < 0 ? y.missing : y.stayed}</dt><dd><Money amount={Math.abs(totals.kept)} /></dd></div>
      </dl>
      {totals.invested !== 0 && <p className="mt-3 text-quiet">{t.overview.invested(totals.invested, totals.kept)}</p>}
      {(proven > 0 || !sortFirst) && <p className={cx('mt-4 max-w-2xl', proven > 0 ? 'border-l-4 border-green pl-4' : 'text-quiet')}>{proven > 0 ? y.proven(proven, year) : y.provenNone(year)}</p>}
      {sortFirst && <SortFirst className="mt-4" />}
    </Section>
  )
}

function Tags({ data: { tags } }: { data: YearDto }) {
  if (!tags.length) return null
  return (
    <Section title={t.tags.title} aside={t.year.tagsAside} className="!mt-16">
      <ul className="border-t border-rule">
        {tags.map((tag) => (
          <li key={tag.id} className="border-b border-rule">
            <Link to="/tags/$id" params={{ id: tag.id }} className="group grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-2.5">
              <span className="min-w-0 break-words underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{tag.name}</span>
              <Money amount={tag.total} />
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
