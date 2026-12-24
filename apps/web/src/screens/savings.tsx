import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type MainKey, type ExperimentDto, isRunning, LIKELY_SHIFTS, RUN_MONTHS, type SavingsDto, type Suggestion } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { monthsQuery, savingsQuery, useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, cx, ErrorNote, Field, Hero, ImportFile, Input, Loading, messageFor, Money, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { CategoryField } from '../ui/category-picker.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { ExperimentChart } from '../ui/line-chart.tsx'
import { SortFirst } from '../ui/sort-again.tsx'
import { useAction } from '../ui/use-action.ts'

const s = t.savings

export function SavingsScreen() {
  const { data, error, refetch } = useQuery(savingsQuery)
  const [starting, setStarting] = useState<{ suggestion: Suggestion | null } | null>(null)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data) return <SavingsLoading />
  const running = data.experiments.filter(isRunning)
  const past = data.experiments.filter((e) => !running.includes(e))
  const proven = data.experiments.filter((e) => e.result.outcome === 'proven')
  return (
    <div className="max-w-4xl">
      <ScreenTitle className={data.measured > 0 ? '' : 'max-w-xl'}>
        {data.measured > 0 ? (
          <>
            <span className="block">{s.measured}</span>{' '}
            <Hero amount={data.measured} />
          </>
        ) : s.nothing}
      </ScreenTitle>
      <p className="max-w-xl text-lead text-quiet">{data.measured > 0 ? s.body(proven.length) : s.nothingBody}</p>
      {running.length > 0 && <div className="mt-14 grid grid-cols-1 gap-16">{running.map((e) => <Story key={e.id} experiment={e} />)}</div>}
      <Ideas data={data} onTry={(suggestion) => setStarting({ suggestion })} />
      <Button asChild kind="quiet" className="mt-6"><Link to="/goals">{s.goals}</Link></Button>
      {past.length > 0 && (
        <Section large title={s.past} className="!mt-20">
          <div className="mt-6 grid grid-cols-1 gap-16">{past.map((e) => <Story key={e.id} experiment={e} past />)}</div>
        </Section>
      )}
      <Dialog open={starting !== null} onClose={() => setStarting(null)} title={s.startTitle} lead={s.measureNote}>
        {starting && <Start suggestion={starting.suggestion} startMonth={data.nextStartMonth} onDone={() => setStarting(null)} />}
      </Dialog>
    </div>
  )
}

function Story({ experiment, past }: { experiment: ExperimentDto; past?: boolean }) {
  const { name } = useCategories()
  const act = useAction()
  const [choosing, setChoosing] = useState(false)
  const { result, title } = experiment
  const Heading = past ? 'h3' : 'h2'
  const finished = result.monthsDone === RUN_MONTHS && result.outcome !== 'too-early'
  const mustSort = result.outcome === 'sort-first'
  const run = result.points.filter((p) => p.phase === 'run')
  const top = [...result.shiftedBy].sort((a, b) => b.amount - a.amount).find((m) => m.amount > 0)
  const verdict = s.verdict(result.outcome, result.gross, result.shifted, top ? name(top.categoryId) : null, result.monthsBelow)
  const exclude = (month: string, excluded: boolean) => act.mutate({ run: () => api.post(`/savings/experiments/${experiment.id}/exclude`, { month, excluded }) })
  return (
    <article aria-label={title}>
      <Heading className={cx('font-semibold tracking-tight', past ? 'text-lead' : 'text-title')}>{title}</Heading>
      <p className="mt-1 text-quiet">
        {experiment.stopped ? s.stopped : finished ? s.period(run[0]?.month ?? experiment.startMonth, run.at(-1)?.month ?? experiment.startMonth) : `${s.running(result.monthsDone)}, ${s.since(experiment.startMonth)}`}
      </p>
      {verdict && !experiment.stopped && <p className={cx('mt-2', result.outcome === 'proven' ? 'text-green' : 'text-ink')}>{verdict}</p>}
      {mustSort && <SortFirst className="mt-3" />}
      {!mustSort && <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-[minmax(0,1fr)_16rem] md:items-end">
        <div className="min-w-0">
          {result.outcome === 'too-early' ? <p className="text-quiet">{s.tooEarly}</p> : (
            <ExperimentChart points={result.points} baseline={result.baseline} baselineLabel={result.baseline === null ? '' : s.baseline(result.baseline)} text={s.chartText(result.points, result.baseline)} months={Math.max(9, result.points.length)} />
          )}
        </div>
        {run.length > 0 && result.baseline !== null && !experiment.stopped && <Sum experiment={experiment} />}
      </div>}
      <p className="mt-3 text-small text-quiet">{s.watched(experiment.watchedCategoryIds.map(name))}</p>
      <div className="flex flex-wrap gap-x-7">
        {result.points.length > 0 && <Button kind="quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{s.monthsMenu}</Button>}
        {!finished && !experiment.stopped && <Button kind="quiet" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.post(`/savings/experiments/${experiment.id}/stop`), say: s.stopped })}>{s.stop}</Button>}
      </div>
      {choosing && (
        <ul className="mt-1 grid animate-enter gap-x-6 md:grid-cols-2">
          {result.points.map((p) => (
            <li key={p.month}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="checkbox" className="size-5 accent-green" checked={p.excluded} disabled={act.isPending} onChange={(e) => exclude(p.month, e.target.checked)} />
                {s.unusual(p.month)}
              </label>
            </li>
          ))}
        </ul>
      )}
    </article>
  )
}

/** Written like a sum on paper. */
function Sum({ experiment }: { experiment: ExperimentDto }) {
  const { name } = useCategories()
  const { result } = experiment
  const category = name(experiment.categoryId)
  const line = 'flex items-baseline justify-between gap-4 py-1'
  return (
    <dl>
      <div className={line}>
        <dt className="text-quiet">{result.gross < 0 ? s.moreSpent(category) : s.gross(category)}</dt>
        <dd><Money amount={result.gross} /></dd>
      </div>
      {result.shiftedBy.filter((m) => m.amount > 0).map((m) => (
        <div key={m.categoryId} className={line}>
          <dt className="text-quiet">{s.shifted(name(m.categoryId))}</dt>
          <dd><Money amount={-m.amount} /></dd>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-ink pt-2 text-lead font-semibold">
        <dt>{result.outcome === 'running' ? s.netSoFar : result.net > 0 ? s.net : s.netFailed}</dt>
        <dd className={result.net > 0 ? 'text-green' : ''}><Money amount={result.net} /></dd>
      </div>
    </dl>
  )
}

function Ideas({ data, onTry }: { data: SavingsDto; onTry: (suggestion: Suggestion | null) => void }) {
  const act = useAction()
  const { data: months } = useQuery(monthsQuery)
  const enough = (months?.months.length ?? 3) >= 3
  return (
    <Section large title={s.ideas} className="!mt-20 scroll-mt-8">
      <div id="ideas">
        {data.suggestions.length === 0 ? (enough ? <p className="text-quiet">{s.noIdeas}</p> : <><p className="mb-4 text-quiet">{s.ideasLater}</p><ImportFile /></>) : (
          <ul className="border-t border-rule">
            {data.suggestions.map((idea) => {
              const { title, reason } = s.suggestion(idea)
              return (
                <li key={idea.key} className="grid gap-x-8 gap-y-3 border-b border-rule py-5 md:grid-cols-[1fr_auto] md:items-center">
                  <div>
                    <p className="text-lead font-semibold tracking-tight">{title}</p>
                    <p className="mt-0.5 max-w-lg text-quiet">{reason} <span className="font-medium text-ink">{s.yearly(idea.yearly)}.</span></p>
                  </div>
                  <div className="flex gap-6">
                    <Button aria-label={`${s.tryIt}: ${title}`} onClick={() => onTry(idea)}>{s.tryIt}</Button>
                    <Button kind="quiet" aria-label={`${s.notForUs}: ${title}`} disabled={act.isPending} onClick={() => act.mutate({ run: () => api.post('/savings/decline', { key: idea.key }), say: s.declined })}>{s.notForUs}</Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <Button kind="quiet" className={cx('mt-2', !enough && 'ml-3')} onClick={() => onTry(null)}>{s.own}</Button>
      </div>
    </Section>
  )
}

function Start({ suggestion, startMonth, onDone }: { suggestion: Suggestion | null; startMonth: string; onDone: () => void }) {
  const { mains, byId, isOffered } = useCategories()
  const act = useAction()
  const likelyShifts = (id: string) => {
    const keys: string[] = LIKELY_SHIFTS[byId.get(id)?.key as MainKey] ?? []
    return mains.filter((c) => isOffered(c) && keys.includes(c.key)).map((c) => c.id)
  }
  const [title, setTitle] = useState(suggestion ? s.suggestion(suggestion).title : '')
  const [categoryId, setCategoryId] = useState(suggestion?.categoryId ?? '')
  const [watched, setWatched] = useState(() => (suggestion ? likelyShifts(suggestion.categoryId) : []))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    act.mutate({ run: () => api.post('/savings/experiments', { title, categoryId, watchedCategoryIds: watched, suggestionKey: suggestion?.key ?? null }), say: s.started }, { onSuccess: onDone })
  }
  const flexible = mains.filter((c) => c.kind === 'FLEXIBLE' && isOffered(c) && c.id !== categoryId)
  // Those that are likely stay where they are, also when somebody takes the tick away.
  const [all, setAll] = useState(false)
  const likely = categoryId ? likelyShifts(categoryId) : []
  const offered = all || likely.length === 0 ? flexible : flexible.filter((c) => likely.includes(c.id) || watched.includes(c.id))
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-5">
      <Field label={s.what}>{(id) => <Input id={id} required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
      <Field label={s.where}>{(id) => <CategoryField id={id} label={s.where} purpose="savings" value={categoryId} onPick={(next) => { setCategoryId(next); setWatched(likelyShifts(next)) }} />}</Field>
      <fieldset>
        <legend className="text-small font-medium text-quiet">{s.watch}</legend>
        <div className="mt-1 grid grid-cols-2 gap-x-4">
          {offered.map((c) => (
            <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 leading-tight">
              <input type="checkbox" className="size-5 shrink-0 accent-green" checked={watched.includes(c.id)} disabled={!watched.includes(c.id) && watched.length >= 5} onChange={(e) => setWatched(e.target.checked ? [...watched, c.id] : watched.filter((w) => w !== c.id))} />
              {c.name}
            </label>
          ))}
        </div>
        {offered.length < flexible.length && <Button kind="quiet" onClick={() => setAll(true)}>{s.watchMore}</Button>}
        <p className="mt-1 text-small text-quiet">{s.watchHint}</p>
      </fieldset>
      {act.isError && <p role="alert" className="text-red">{messageFor(act.error)}</p>}
      <div className="flex justify-end gap-3">
        <Button onClick={onDone}>{t.common.cancel}</Button>
        <Button kind="primary" type="submit" disabled={!categoryId || !title.trim() || act.isPending}>{s.start(startMonth)}</Button>
      </div>
    </form>
  )
}

const SavingsLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-72" />
    <Placeholder className="mt-3 h-[calc(var(--text-hero)*0.95)] w-80 max-w-full" />
    <Placeholder className="mt-4 h-7 w-96 max-w-full" />
    <Placeholder className="mt-14 h-9 w-80 max-w-full" />
    <div className="squares mt-8 h-56 md:mr-[18.500rem]" />
  </Loading>
)
