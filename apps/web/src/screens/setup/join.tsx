import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { api } from '../../lib/api.ts'
import { keepPicked } from '../../lib/language.ts'
import { carryCode, forget, passCode, passedCode } from '../../lib/session.ts'
import { t } from '../../strings.ts'
import { Button, Coin, Field, Input, messageFor, ScreenTitle } from '../../ui/basics.tsx'
import { PickLanguage } from '../../ui/language.tsx'
import { isTooShort, NewPassword } from '../../ui/new-password.tsx'
import { StepActions } from '../../ui/steps.tsx'

const s = t.setup

/** The second person comes in with a code and chooses a password nobody else knows. */
export function JoinScreen() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const [code, setCode] = useState(passedCode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [tooShort, setTooShort] = useState(false)
  const join = useMutation({
    mutationFn: () => api.post('/setup/join', { code, email, password }),
    onSuccess: async () => {
      await keepPicked(true)
      passCode('')
      forget(client)
      await navigate({ to: '/setup' })
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setTooShort(isTooShort(password))
    if (!isTooShort(password)) join.mutate()
  }
  return (
    <div className="mx-auto max-w-[70rem] px-5 pb-16 md:px-10">
      <header className="flex items-center justify-between gap-4 pt-4 md:pt-8"><p className="flex min-h-11 items-center gap-2 font-bold tracking-tight"><Coin className="size-7" />{t.app}</p><PickLanguage onLeave={() => carryCode(code)} /></header>
      <main className="max-w-xl pt-8 md:pt-14">
        <form onSubmit={submit}>
          <ScreenTitle>{s.joinTitle}</ScreenTitle>
          <p className="mt-2 text-lead text-quiet">{s.joinBody}</p>
          <div className="mt-8 grid max-w-md gap-4">
            <Field label={s.code}>{(id) => <Input id={id} required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
            <Field label={t.login.email} hint={s.emailHint}>{(id, note) => <Input id={id} type="email" required maxLength={200} autoComplete="username" aria-describedby={note} value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <NewPassword value={password} onChange={setPassword} tooShort={tooShort && isTooShort(password)} />
            <p className="text-small text-ochre">{s.noReset}</p>
          </div>
          {join.isError && <p role="alert" className="mt-4 text-red">{messageFor(join.error)}</p>}
          <StepActions>
            <Button type="submit" kind="primary" disabled={join.isPending}>{s.join}</Button>
            <Button kind="quiet" asChild><Link to="/login">{s.toLogin}</Link></Button>
          </StepActions>
        </form>
      </main>
    </div>
  )
}
