import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CheckInDto, WorthAnswer } from '@rappen/core'
import { useRef, useState } from 'react'
import { api } from '../../lib/api.ts'
import { checkInQuery } from '../../lib/queries.ts'
import { useKeys } from '../../lib/use-keys.ts'
import { chfExact, day, t } from '../../strings.ts'
import { Button, cx, messageFor, ScreenTitle, shopSize } from '../../ui/basics.tsx'
import { useToast } from '../../ui/toast.tsx'
import { StepActions } from '../../ui/steps.tsx'
import type { StepProps } from './check-in.tsx'

const c = t.checkIn
/** The order on screen: yes, meh, no. */
const SCORES: WorthAnswer[] = [2, 1, 0]

export function Rate({ data, partner, go, busy }: StepProps) {
  const client = useQueryClient()
  const toast = useToast()
  const { queryKey } = checkInQuery(data.month)
  const { purchases } = data
  const [at, setAt] = useState(() => {
    const open = purchases.findIndex((p) => p.score === null)
    return open === -1 ? purchases.length : open
  })
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const store = (id: string, score: WorthAnswer | null) =>
    client.setQueryData<CheckInDto>(queryKey, (old) => old && { ...old, purchases: old.purchases.map((p) => (p.row.id === id ? { ...p, score } : p)) })

  const answer = (index: number, score: WorthAnswer) => {
    const purchase = purchases[index]
    if (!purchase) return
    const { row, score: before } = purchase
    store(row.id, score)
    setAt(index + 1)
    line.current = line.current.then(() => api.post(`/check-ins/${data.month}/ratings`, { transactionId: row.id, score })).catch((error: unknown) => {
      store(row.id, before)
      setAt(index)
      toast.fail(error)
    })
  }
  const finish = useMutation({
    mutationFn: async () => {
      await line.current
      return api.post<CheckInDto>(`/check-ins/${data.month}/finish-rating`)
    },
    onSuccess: async (next) => {
      client.setQueryData(queryKey, next)
      await client.invalidateQueries({ queryKey: ['ledger'] })
    },
  })
  const previous = () => (at > 0 ? setAt(at - 1) : go('review'))
  useKeys({ ...Object.fromEntries(SCORES.map((score, i) => [String(i + 1), () => answer(at, score)])), ArrowLeft: () => at > 0 && setAt(at - 1), ArrowRight: () => purchases[at] && purchases[at].score !== null && setAt(at + 1) })

  const current = purchases[at]
  if (!current) {
    const open = purchases.findIndex((p) => p.score === null)
    return (
      <div className="max-w-3xl">
        <ScreenTitle>{purchases.length ? c.rateDone : c.rateNone}</ScreenTitle>
        {purchases.length > 0 && <p className="mt-2 max-w-lg text-lead text-quiet">{c.rateFinishBody}</p>}
        <StepActions>
          <Button kind="primary" disabled={finish.isPending} onClick={() => (open === -1 ? finish.mutate() : setAt(open))}>{purchases.length ? c.rateFinish : c.next}</Button>
          <Button kind="quiet" disabled={busy} onClick={previous}>{t.common.back}</Button>
        </StepActions>
        {finish.isError && <p role="alert" className="mt-4 text-red">{messageFor(finish.error)}</p>}
      </div>
    )
  }
  const { row } = current
  return (
    <div className="max-w-4xl">
      <div className="flex items-baseline justify-between gap-4">
        <ScreenTitle className="!text-lead !text-quiet">{c.rateTitle}</ScreenTitle>
        <p className="text-quiet" aria-live="polite">{c.rateOf(at + 1, purchases.length)}</p>
      </div>
      <div key={row.id} className="animate-enter">
        <div className="flex min-h-[11.500rem] flex-col justify-center md:min-h-[14rem]">
          <p className={cx('font-semibold text-balance', shopSize(row.merchantName, 'text-[clamp(2.500rem,1.6rem+4vw,5rem)] leading-[1] tracking-[-0.035em]'))}>{row.merchantName}</p>
          <p className="mt-3 text-lead text-quiet">{chfExact(-row.amount)}, {day(row.date)}</p>
        </div>
        <div role="group" aria-label={`${c.rateTitle} ${row.merchantName}`} className="grid gap-3 md:grid-cols-3">
          {SCORES.map((score, i) => {
            const [name, meaning] = c.answers[i]!
            return (
              <button
                key={score}
                type="button"
                aria-pressed={current.score === score}
                onClick={() => answer(at, score)}
                className={cx('min-h-20 rounded-sm border px-5 py-3 text-left transition-colors duration-150 md:min-h-36 md:py-5', current.score === score ? 'border-green bg-green text-on-green' : 'border-edge hover:border-green hover:bg-green-soft')}
              >
                <span className="block text-title font-semibold tracking-tight">{name}</span>
                <span className={cx('block', current.score !== score && 'text-quiet')}>{meaning}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8">
        <Button kind="quiet" disabled={busy} onClick={previous}>{t.common.back}</Button>
        <p className="text-small text-quiet">{c.rateSecret(partner)}</p>
      </div>
    </div>
  )
}
