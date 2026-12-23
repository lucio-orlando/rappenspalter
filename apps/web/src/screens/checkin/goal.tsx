import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CheckInDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../../lib/api.ts'
import { checkInQuery } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../../ui/basics.tsx'
import { StepActions } from '../../ui/steps.tsx'
import type { StepProps } from './check-in.tsx'

const c = t.checkIn

export function Goal({ data, partner, go, busy }: StepProps) {
  const client = useQueryClient()
  const [changing, setChanging] = useState(false)
  const [own, setOwn] = useState('')
  const save = useMutation({
    mutationFn: (goal: string) => api.post<CheckInDto>(`/check-ins/${data.month}/goal`, { goal }),
    onSuccess: (next) => {
      client.setQueryData(checkInQuery(data.month).queryKey, next)
      go('done')
    },
  })
  const pending = busy || save.isPending
  const back = <Button kind="quiet" disabled={pending} onClick={() => go('results')}>{t.common.back}</Button>
  if (data.goal && !changing) {
    return (
      <div className="max-w-3xl">
        <ScreenTitle className="!text-lead !text-quiet">{c.goalSaved(partner, data.goal.mine)}</ScreenTitle>
        <p className="mt-3 text-[clamp(2.250rem,1.6rem+2.6vw,3.500rem)] leading-[1.05] font-semibold tracking-[-0.03em] text-balance">{data.goal.text}</p>
        <StepActions>
          <Button kind="primary" disabled={pending} onClick={() => go('done')}>{c.goalKeep}</Button>
          <Button disabled={pending} onClick={() => setChanging(true)}>{c.goalChange}</Button>
          {back}
        </StepActions>
      </div>
    )
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (own.trim()) save.mutate(own.trim())
  }
  return (
    <div className="max-w-3xl">
      <ScreenTitle>{c.goalTitle}</ScreenTitle>
      <p className="mt-1 text-quiet">{c.goalLead}</p>
      {(data.suggestions.length > 0 || data.lastGoal) && (
        <ul className="mt-7 border-t border-rule">
          {data.lastGoal && (
            <li className="border-b border-rule">
              <button type="button" disabled={pending} onClick={() => save.mutate(data.lastGoal!)} className="block w-full py-4 text-left transition-colors hover:bg-green-soft">
                <span className="block text-lead font-semibold tracking-tight break-words underline decoration-edge underline-offset-4">{data.lastGoal}</span>
                <span className="text-quiet">{c.goalAgain}</span>
              </button>
            </li>
          )}
          {data.suggestions.map((idea) => {
            const { title, reason } = t.savings.suggestion(idea)
            return (
              <li key={idea.key} className="border-b border-rule">
                <button type="button" disabled={pending} onClick={() => save.mutate(title)} className="block w-full py-4 text-left transition-colors hover:bg-green-soft">
                  <span className="block text-lead font-semibold tracking-tight underline decoration-edge underline-offset-4">{title}</span>
                  <span className="text-quiet">{reason}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <form onSubmit={submit} className="mt-8 grid max-w-xl gap-5">
        <Field label={c.goalOwn} hint={c.goalOwnHint}>{(id, note) => <Input id={id} aria-describedby={note} maxLength={160} value={own} onChange={(e) => setOwn(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Button type="submit" kind="primary" disabled={pending || !own.trim()}>{c.goalSave}</Button>
          <Button kind="quiet" disabled={pending} onClick={() => go('done')}>{c.goalNone}</Button>
          {back}
        </div>
      </form>
      {save.isError && <p role="alert" className="mt-4 text-red">{messageFor(save.error)}</p>}
    </div>
  )
}
