import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useSearch } from '@tanstack/react-router'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { loginOptionsQuery } from '../lib/queries.ts'
import { useEnter } from '../lib/session.ts'
import { t } from '../strings.ts'
import { PickLanguage } from '../ui/language.tsx'
import { Button, Coin, Field, Input, messageFor, ScreenTitle } from '../ui/basics.tsx'

export function LoginScreen() {
  const goOn = useEnter()
  const { data: options } = useQuery(loginOptionsQuery)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [stay, setStay] = useState(false)
  const { idle } = useSearch({ from: '/login' })
  const enter = useMutation({
    mutationFn: (how: { demo: string } | 'password') =>
      how === 'password' ? api.post('/auth/login', { email, password, stay }) : api.post('/auth/demo', { email: how.demo }),
    onSuccess: () => goOn(),
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    enter.mutate('password')
  }
  const demo = options?.demo ?? []
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="squares flex flex-col justify-between border-0 px-6 py-6 md:px-14 md:py-12">
        <div className="flex items-center justify-between gap-4">
          <p className="flex items-center gap-2 font-bold tracking-tight">
            <Coin className="size-7" /> {t.app}
          </p>
          <PickLanguage />
        </div>
        <p className="mt-12 mb-6 max-w-[11ch] text-[clamp(2.75rem,1.5rem+5vw,5.250rem)] leading-[0.98] font-semibold tracking-[-0.035em] text-balance lg:mb-0 lg:max-w-[12ch]">{t.promise}</p>
      </div>
      <div className="flex flex-col justify-center px-6 py-10 md:px-14">
        <div className="w-full max-w-sm">
          <ScreenTitle>{t.login.title}</ScreenTitle>
          {idle && <p role="status" className="mt-3 text-quiet">{t.login.ended}</p>}
          {demo.length > 0 && (
            <div className="mt-6 border-b border-rule pb-8">
              <p className="text-quiet">{t.login.demoBody}</p>
              {options?.openDemo && <p className="mt-2 text-quiet">{t.login.openDemo}</p>}
              <div className="mt-4 grid grid-cols-1 gap-3">
                {demo.map((person, i) => (
                  <Button key={person.email} kind={i === 0 ? 'primary' : 'secondary'} disabled={enter.isPending} onClick={() => enter.mutate({ demo: person.email })}>
                    {t.login.as(person.name)}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <form onSubmit={submit} className="mt-8 grid grid-cols-1 gap-4">
            {demo.length > 0 && <h2 className="font-semibold">{t.login.or}</h2>}
            <Field label={t.login.email}>{(id) => <Input id={id} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
            <Field label={t.login.password}>{(id) => <Input id={id} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" className="size-5 shrink-0 accent-green" checked={stay} onChange={(e) => setStay(e.target.checked)} />
              <span>
                {t.login.stay}
                <span className="block text-small text-quiet">{t.login.stayHint}</span>
              </span>
            </label>
            {enter.isError && (
              <p role="alert" className="text-red">
                {messageFor(enter.error)}
              </p>
            )}
            <Button type="submit" kind={demo.length ? 'secondary' : 'primary'} disabled={enter.isPending}>
              {t.login.submit}
            </Button>
            <Button kind="quiet" asChild className="justify-self-start"><Link to="/forgot">{t.login.forgot}</Link></Button>
            {options?.invited && <Button kind="quiet" asChild className="justify-self-start"><Link to="/join">{t.setup.haveCode}</Link></Button>}
          </form>
        </div>
      </div>
    </main>
  )
}
