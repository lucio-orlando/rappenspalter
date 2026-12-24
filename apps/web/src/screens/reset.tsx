import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../lib/api.ts'
import { loginOptionsQuery } from '../lib/queries.ts'
import { resetToken } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../ui/basics.tsx'
import { NewPassword, useNewPassword } from '../ui/new-password.tsx'
import { Outside } from '../ui/outside.tsx'
import { StepActions } from '../ui/steps.tsx'

const r = t.reset
const ToLogin = ({ kind = 'quiet' }: { kind?: 'quiet' | 'primary' }) => <Button kind={kind} asChild><Link to="/login">{t.setup.toLogin}</Link></Button>

/** Asks for the mail. Says the same whether somebody lives here or not. */
export function ForgotScreen() {
  const { data: options } = useQuery(loginOptionsQuery)
  const [email, setEmail] = useState('')
  const ask = useMutation({ mutationFn: () => api.post('/auth/forgot', { email }) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    ask.mutate()
  }
  if (!options) return <Outside><ScreenTitle>{r.forgotTitle}</ScreenTitle></Outside>
  if (!options.mail || ask.isSuccess) {
    return (
      <Outside key="answer">
        <ScreenTitle>{ask.isSuccess ? r.sentTitle : r.forgotTitle}</ScreenTitle>
        <p className="mt-2 text-lead text-quiet">{ask.isSuccess ? r.sentBody : r.noMail}</p>
        <StepActions><ToLogin /></StepActions>
      </Outside>
    )
  }
  return (
    <Outside key="question">
      <form onSubmit={submit}>
        <ScreenTitle>{r.forgotTitle}</ScreenTitle>
        <p className="mt-2 text-lead text-quiet">{r.forgotBody}</p>
        <div className="mt-8 max-w-md">
          <Field label={t.login.email}>{(id) => <Input id={id} type="email" required maxLength={200} autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        </div>
        {ask.isError && <p role="alert" className="mt-4 text-red">{ask.error instanceof ApiError && ask.error.code === 'too-many-attempts' ? r.tooMany : messageFor(ask.error)}</p>}
        <StepActions>
          <Button type="submit" kind="primary" disabled={ask.isPending}>{r.send}</Button>
          <ToLogin />
        </StepActions>
      </form>
    </Outside>
  )
}

/** Where the link of the mail leads. */
export function ResetScreen() {
  const password = useNewPassword()
  const save = useMutation({ mutationFn: () => api.post('/auth/reset', { token: resetToken(), password: password.value }) })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password.check()) save.mutate()
  }
  if (save.isSuccess) {
    return (
      <Outside key="done" canPick={false}>
        <ScreenTitle>{r.doneTitle}</ScreenTitle>
        <p className="mt-2 text-lead text-quiet">{r.doneBody}</p>
        <StepActions><ToLogin kind="primary" /></StepActions>
      </Outside>
    )
  }
  return (
    <Outside canPick={false}>
      <form onSubmit={submit}>
        <ScreenTitle>{r.title}</ScreenTitle>
        <p className="mt-2 text-lead text-quiet">{r.body}</p>
        <div className="mt-8 max-w-md"><NewPassword label={t.household.newPassword} {...password.field} /></div>
        {save.isError && <p role="alert" className="mt-4 text-red">{messageFor(save.error)}</p>}
        <StepActions>
          <Button type="submit" kind="primary" disabled={save.isPending}>{t.household.savePassword}</Button>
          <Button kind="quiet" asChild><Link to="/forgot">{r.another}</Link></Button>
        </StepActions>
      </form>
    </Outside>
  )
}
