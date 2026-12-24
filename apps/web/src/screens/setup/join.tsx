import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { api } from '../../lib/api.ts'
import { carryCode, passCode, passedCode, useEnter } from '../../lib/session.ts'
import { t } from '../../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../../ui/basics.tsx'
import { NewPassword, useNewPassword } from '../../ui/new-password.tsx'
import { Outside } from '../../ui/outside.tsx'
import { StepActions } from '../../ui/steps.tsx'

const s = t.setup

/** The second person comes in with a code and chooses a password nobody else knows. */
export function JoinScreen() {
  const enter = useEnter()
  const [code, setCode] = useState(passedCode)
  const [email, setEmail] = useState('')
  const password = useNewPassword()
  const join = useMutation({
    mutationFn: () => api.post('/setup/join', { code, email, password: password.value }),
    onSuccess: async () => {
      passCode('')
      await enter(true)
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password.check()) join.mutate()
  }
  return (
    <Outside onLanguage={() => carryCode(code)}>
        <form onSubmit={submit}>
          <ScreenTitle>{s.joinTitle}</ScreenTitle>
          <p className="mt-2 text-lead text-quiet">{s.joinBody}</p>
          <div className="mt-8 grid max-w-md gap-4">
            <Field label={s.code}>{(id) => <Input id={id} required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
            <Field label={t.login.email} hint={password.options?.mail ? s.emailHintMail : s.emailHint}>{(id, note) => <Input id={id} type="email" required maxLength={200} autoComplete="username" aria-describedby={note} value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <NewPassword {...password.field} />
            {!password.options?.mail && <p className="text-small text-ochre">{s.noReset}</p>}
          </div>
          {join.isError && <p role="alert" className="mt-4 text-red">{messageFor(join.error)}</p>}
          <StepActions>
            <Button type="submit" kind="primary" disabled={join.isPending}>{s.join}</Button>
            <Button kind="quiet" asChild><Link to="/login">{s.toLogin}</Link></Button>
          </StepActions>
        </form>
    </Outside>
  )
}
