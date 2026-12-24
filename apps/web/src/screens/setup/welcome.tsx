import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { SessionStateDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../../lib/api.ts'
import { keepPicked, pickedNow } from '../../lib/language.ts'
import { loginOptionsQuery, meQuery } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../../ui/basics.tsx'
import { NewPassword, useNewPassword } from '../../ui/new-password.tsx'
import { StepActions } from '../../ui/steps.tsx'

const s = t.setup

const refusalOf = (error: unknown) => {
  if (!(error instanceof ApiError)) return null
  return error.code === 'setup-code-wrong' ? 'code' : error.code === 'password-weak' ? 'password' : null
}

/** The two steps before there is anybody to log in. Nothing is stored until both are filled in. */
export function Welcome({ step, onStep }: { step: 'you' | 'partner'; onStep: (step: 'you' | 'partner') => void }) {
  const client = useQueryClient()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const password = useNewPassword()
  const [setupCode, setSetupCode] = useState('')
  const navigate = useNavigate()
  const [partnerName, setPartnerName] = useState('')
  const create = useMutation({
    mutationFn: () => api.post('/setup', { name, email, password: password.value, partnerName, setupCode }),
    onSuccess: async () => {
      pickedNow()
      // On a server the phone comes first, and the setup goes on after it.
      if (!(await api.get<SessionStateDto>('/auth/session')).signedIn) return navigate({ to: '/second-step' })
      await keepPicked()
      client.removeQueries({ queryKey: loginOptionsQuery.queryKey })
      window.scrollTo(0, 0)
      await client.fetchQuery(meQuery)
    },
    // Both were typed on the first page, so that is where they can be put right.
    onError: (error) => refusalOf(error) && onStep('you'),
  })
  const refused = refusalOf(create.error)
  const isServer = password.options?.server ?? false
  const next = (event: FormEvent) => {
    event.preventDefault()
    if (step === 'partner') return create.mutate()
    if (!password.check()) return
    create.reset()
    onStep('partner')
  }
  return (
    <form key={step} onSubmit={next} className="max-w-xl animate-enter">
      {step === 'you' ? (
        <>
          <ScreenTitle>{s.youTitle}</ScreenTitle>
          <p className="mt-2 text-lead text-quiet">{isServer ? s.youBodyServer : s.youBody}</p>
          <div className="mt-8 grid max-w-md gap-4">
            {isServer && <Field label={s.setupCode} hint={s.setupCodeHint} error={refused === 'code' ? messageFor(create.error) : null}>{(id, note) => <Input id={id} required aria-invalid={refused === 'code'} maxLength={200} autoComplete="off" spellCheck={false} aria-describedby={note} value={setupCode} onChange={(e) => setSetupCode(e.target.value)} />}</Field>}
            <Field label={s.yourName}>{(id) => <Input id={id} required maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
            <Field label={t.login.email} hint={password.options?.mail ? s.emailHintMail : s.emailHint}>{(id, note) => <Input id={id} type="email" required maxLength={200} autoComplete="username" aria-describedby={note} value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <NewPassword {...password.field} refused={refused === 'password' ? messageFor(create.error) : null} />
            {!password.options?.mail && <p className="text-small text-ochre">{s.noReset}</p>}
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
      {create.isError && !refused && <p role="alert" className="mt-4 text-red">{messageFor(create.error)}</p>}
      <StepActions>
        <Button type="submit" kind="primary" disabled={create.isPending}>{s.next}</Button>
        {step === 'partner' && <Button kind="quiet" onClick={() => onStep('you')}>{t.common.back}</Button>}
      </StepActions>
    </form>
  )
}
