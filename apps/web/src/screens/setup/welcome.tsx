import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api } from '../../lib/api.ts'
import { keepPicked } from '../../lib/language.ts'
import { loginOptionsQuery, meQuery } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../../ui/basics.tsx'
import { isTooShort, NewPassword } from '../../ui/new-password.tsx'
import { StepActions } from '../../ui/steps.tsx'

const s = t.setup

/** The two steps before there is anybody to log in. Nothing is stored until both are filled in. */
export function Welcome({ step, onStep }: { step: 'you' | 'partner'; onStep: (step: 'you' | 'partner') => void }) {
  const client = useQueryClient()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [partnerName, setPartnerName] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const create = useMutation({
    mutationFn: () => api.post('/setup', { name, email, password, partnerName }),
    onSuccess: async () => {
      await keepPicked(true)
      client.removeQueries({ queryKey: loginOptionsQuery.queryKey })
      window.scrollTo(0, 0)
      await client.fetchQuery(meQuery)
    },
  })
  const next = (event: FormEvent) => {
    event.preventDefault()
    if (step === 'partner') return create.mutate()
    setTooShort(isTooShort(password))
    if (!isTooShort(password)) onStep('partner')
  }
  return (
    <form key={step} onSubmit={next} className="max-w-xl animate-enter">
      {step === 'you' ? (
        <>
          <ScreenTitle>{s.youTitle}</ScreenTitle>
          <p className="mt-2 text-lead text-quiet">{s.youBody}</p>
          <div className="mt-8 grid max-w-md gap-4">
            <Field label={s.yourName}>{(id) => <Input id={id} required maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <Field label={t.login.email} hint={s.emailHint}>{(id, note) => <Input id={id} type="email" required maxLength={200} autoComplete="username" aria-describedby={note} value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <NewPassword value={password} onChange={setPassword} tooShort={tooShort && isTooShort(password)} />
            <p className="text-small text-ochre">{s.noReset}</p>
          </div>
        </>
      ) : (
        <>
          <ScreenTitle>{s.partnerTitle}</ScreenTitle>
          <p className="mt-2 text-lead text-quiet">{s.partnerBody}</p>
          <div className="mt-8 max-w-md">
            <Field label={s.partnerName}>{(id) => <Input id={id} required maxLength={40} autoComplete="off" value={partnerName} onChange={(e) => setPartnerName(e.target.value)} />}</Field>
          </div>
        </>
      )}
      {create.isError && <p role="alert" className="mt-4 text-red">{messageFor(create.error)}</p>}
      <StepActions>
        <Button type="submit" kind="primary" disabled={create.isPending}>{s.next}</Button>
        {step === 'partner' && <Button kind="quiet" onClick={() => onStep('you')}>{t.common.back}</Button>}
      </StepActions>
    </form>
  )
}
