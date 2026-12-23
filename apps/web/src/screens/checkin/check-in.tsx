import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { CHECK_IN_STEPS, type CheckInDto, type CheckInStep } from '@rappen/core'
import { type ReactNode, useEffect, useState } from 'react'
import { api } from '../../lib/api.ts'
import { useDroppedFiles } from '../../lib/dropped-files.ts'
import { checkInQuery, meQuery } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Coin, cx, ErrorNote, Loading, messageFor, Placeholder, ScreenTitle } from '../../ui/basics.tsx'
import { DropAnywhere } from '../../ui/shell.tsx'
import { Importer } from '../import/import.tsx'
import { Reviewer } from '../review/review.tsx'
import { Goal } from './goal.tsx'
import { Rate } from './rate.tsx'
import { Results } from './results.tsx'

const c = t.checkIn
export interface StepProps {
  data: CheckInDto
  partner: string
  go: (step: CheckInStep) => void
  busy: boolean
}

export function CheckInScreen() {
  const { month } = useParams({ from: '/signed-in/check-in/$month' })
  const client = useQueryClient()
  const { data: me } = useQuery(meQuery)
  const { data, error, refetch } = useQuery({
    ...checkInQuery(month),
    // While waiting for the partner, look again now and then.
    refetchInterval: ({ state }) => (state.data?.iAmDone && !state.data.results ? 5000 : false),
  })
  const move = useMutation({
    mutationFn: (step: CheckInStep) => api.post<CheckInDto>(`/check-ins/${month}/step`, { step }),
    onSuccess: (next) => {
      client.setQueryData(checkInQuery(month).queryKey, next)
      void client.invalidateQueries({ queryKey: ['ledger', 'overview'] })
      window.scrollTo(0, 0)
    },
  })
  const { mutate } = move
  // The partner finished while this person was waiting.
  const opened = data?.step === 'rate' && data.results !== null
  useEffect(() => {
    if (opened) mutate('results')
  }, [opened, mutate])

  useEffect(() => {
    document.title = `${c.title(month)} – ${t.app}`
  }, [month])

  const partner = me?.partnerName ?? ''
  const step = data?.step ?? 'import'
  const props = data && { data, partner, go: (next: CheckInStep) => mutate(next), busy: move.isPending }
  return (
    <div className="mx-auto flex min-h-dvh max-w-[70rem] flex-col px-5 pb-16 md:px-10">
      <header className="flex items-center justify-between gap-4 pt-4 md:pt-8">
        <p className="flex min-h-11 items-center gap-2 font-bold tracking-tight"><Coin className="size-7" />{c.title(month)}</p>
        {step !== 'done' && <Button kind="quiet" asChild><Link to="/month/$month" params={{ month }}>{c.leave}</Link></Button>}
      </header>
      <Steps step={step} />
      <main className="flex-1 pt-8 md:pt-14">
        {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : !props ? (
          <Loading><Placeholder className="h-10 w-96 max-w-full" /><Placeholder className="mt-8 h-48 max-w-2xl" /></Loading>
        ) : (
          <div key={step} className="animate-enter">
            {step === 'import' && <ImportStep {...props} />}
            {step === 'review' && <ReviewStep {...props} />}
            {step === 'rate' && (props.data.iAmDone ? <Waiting {...props} onLook={() => void refetch()} /> : <Rate {...props} />)}
            {step === 'results' && <Results {...props} />}
            {step === 'goal' && <Goal {...props} />}
            {step === 'done' && <Done {...props} />}
          </div>
        )}
        {move.isError && <p role="alert" className="mt-6 text-red">{messageFor(move.error)}</p>}
      </main>
      <DropAnywhere />
    </div>
  )
}

/** Five squares, one after the other. */
function Steps({ step }: { step: CheckInStep }) {
  const at = CHECK_IN_STEPS.indexOf(step)
  return (
    <div className="mt-4 md:mt-6">
      {step !== 'done' && <p className="sr-only" role="status">{c.stepOf(at + 1, c.steps[step])}</p>}
      <ol aria-hidden className="grid grid-cols-5 gap-1">
        {CHECK_IN_STEPS.slice(0, 5).map((s, i) => (
          <li key={s} className={cx('text-small', i === at ? 'font-bold' : 'text-quiet')}>
            <span className={cx('mb-1.5 block h-2 transition-colors duration-200', i < at ? 'bg-green' : i === at ? 'bg-ink' : 'bg-square')} />
            {c.steps[s]}
          </li>
        ))}
      </ol>
    </div>
  )
}

export const StepActions = ({ children }: { children: ReactNode }) => <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>

function ImportStep({ data, go, busy }: StepProps) {
  const dropped = useDroppedFiles()
  const complete = data.accounts.length > 0 && data.accounts.every((a) => a.complete)
  const [adding, setAdding] = useState(false)
  // Once files are on the table they stay there, even when the waiting list is empty again.
  if (dropped.length > 0 && !adding) setAdding(true)
  const open = adding || data.accounts.length === 0
  return (
    <div className="max-w-3xl">
      <ScreenTitle>{c.importTitle(data.month)}</ScreenTitle>
      {data.accounts.length > 0 && (
        <ul className="mt-6 border-t border-rule">
          {data.accounts.map((a) => (
            <li key={a.name} className="flex flex-wrap justify-between gap-x-6 border-b border-rule py-3">
              <span className="font-semibold">{a.name}</span>
              <span className={a.complete ? 'text-green' : 'text-ochre'}>{a.complete ? c.complete : c.incomplete}</span>
              <span className="w-full text-small text-quiet">{c.through(a.lastDate)}</span>
            </li>
          ))}
        </ul>
      )}
      {open && <Importer onDone={() => go('review')} />}
      <StepActions>
        {data.accounts.length > 0 && <Button kind={open ? 'secondary' : 'primary'} disabled={busy} onClick={() => go('review')}>{complete ? c.importDone : c.importAnyway}</Button>}
        {!open && <Button kind="quiet" onClick={() => setAdding(true)}>{c.addFiles}</Button>}
      </StepActions>
    </div>
  )
}

function ReviewStep({ data, go, busy }: StepProps) {
  const [sorting, setSorting] = useState(false)
  const back = <Button kind="quiet" disabled={busy} onClick={() => go('import')}>{t.common.back}</Button>
  if (sorting) return <Reviewer onDone={() => go('rate')} />
  return (
    <div className="max-w-3xl">
      <ScreenTitle>{c.reviewTitle(data.reviewCount)}</ScreenTitle>
      <p className="mt-2 text-lead text-quiet">{data.reviewCount ? c.reviewWhy : c.reviewNothing}</p>
      <StepActions>
        {data.reviewCount > 0 && <Button kind="primary" onClick={() => setSorting(true)}>{c.reviewStart}</Button>}
        <Button kind={data.reviewCount ? 'secondary' : 'primary'} disabled={busy} onClick={() => go('rate')}>{data.reviewCount ? c.reviewLater : c.next}</Button>
        {back}
      </StepActions>
    </div>
  )
}

function Waiting({ data, partner, onLook }: StepProps & { onLook: () => void }) {
  return (
    <div className="squares max-w-3xl px-6 py-14 md:px-12 md:py-20">
      <ScreenTitle className="!text-[clamp(2.250rem,1.6rem+2.6vw,3.500rem)] !leading-[1.02] !tracking-[-0.03em]">{c.waitingTitle(partner)}</ScreenTitle>
      <p className="mt-4 max-w-lg text-lead text-quiet">{c.waitingBody(partner, data.partner !== 'not-started')}</p>
      <StepActions>
        <Button kind="primary" asChild><Link to="/month/$month" params={{ month: data.month }}>{c.waitingAction}</Link></Button>
        <Button kind="quiet" onClick={onLook}>{c.waitingCheck}</Button>
      </StepActions>
    </div>
  )
}

function Done({ data, go, busy }: StepProps) {
  return (
    <div className="squares max-w-3xl px-6 py-14 md:px-12 md:py-20">
      <ScreenTitle className="!text-hero !tracking-[-0.045em]">{c.doneTitle(data.month)}</ScreenTitle>
      <p className="mt-6 max-w-lg text-lead">{c.doneBody(data.goal?.text ?? null)}</p>
      <StepActions>
        <Button kind="primary" asChild><Link to="/month/$month" params={{ month: data.month }}>{c.doneAction}</Link></Button>
        <Button kind="quiet" disabled={busy} onClick={() => go('results')}>{c.seeResults}</Button>
      </StepActions>
    </div>
  )
}
