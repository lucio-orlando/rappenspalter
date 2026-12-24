import { useMutation } from '@tanstack/react-query'
import { Link, useRouteContext } from '@tanstack/react-router'
import type { NewSecondStepDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { withoutReports } from '../lib/activity.ts'
import { api } from '../lib/api.ts'
import { useEnter } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button, Field, Input, messageFor, ScreenTitle } from '../ui/basics.tsx'
import { Outside } from '../ui/outside.tsx'
import { QrCode } from '../ui/qr-code.tsx'
import { StepActions } from '../ui/steps.tsx'

const s = t.secondStep

export const CodeField = ({ value, onChange, label = s.code, hint }: { value: string; onChange: (value: string) => void; label?: string; hint?: string }) => (
  <Field label={label} hint={hint}>
    {(id, note) => <Input id={id} required maxLength={20} inputMode="numeric" autoComplete="one-time-code" spellCheck={false} aria-describedby={note} className="max-w-56 text-lead tracking-widest tabular-nums" value={value} onChange={(e) => onChange(e.target.value)} />}
  </Field>
)

/** What a login still needs after the password. */
export function SecondStepScreen() {
  const { next } = useRouteContext({ from: '/second-step' })
  return next === 'code' ? <EnterCode /> : <FirstTime />
}

function EnterCode() {
  const enter = useEnter()
  const [code, setCode] = useState('')
  const [hasPhone, setHasPhone] = useState(true)
  const send = useMutation({ mutationFn: () => api.post('/auth/code', { code }), onSuccess: () => enter() })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    send.mutate()
  }
  const other = () => {
    setHasPhone(!hasPhone)
    setCode('')
    send.reset()
  }
  return (
    <Outside>
      <form onSubmit={submit}>
        <ScreenTitle>{s.enterTitle}</ScreenTitle>
        <p className="mt-2 text-lead text-quiet">{hasPhone ? s.enterBody : s.recoveryBody}</p>
        <div className="mt-8 max-w-md">
          {hasPhone ? <CodeField key="app" value={code} onChange={setCode} /> : (
            <Field key="recovery" label={s.recoveryCode}>{(id) => <Input id={id} required maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
          )}
          <Button kind="quiet" className="mt-2" onClick={other}>{hasPhone ? s.useRecovery : s.useApp}</Button>
        </div>
        {send.isError && <p role="alert" className="mt-4 text-red">{messageFor(send.error)}</p>}
        <StepActions>
          <Button type="submit" kind="primary" disabled={send.isPending}>{t.login.submit}</Button>
          <Button kind="quiet" asChild><Link to="/login">{t.setup.toLogin}</Link></Button>
        </StepActions>
      </form>
    </Outside>
  )
}

/** A server asks for it before it shows anything. */
function FirstTime() {
  const enter = useEnter()
  return (
    <Outside canPick={false}>
      <ScreenTitle>{s.title}</ScreenTitle>
      <p className="mt-2 mb-8 text-lead text-quiet">{s.why}</p>
      <SetUp start={() => api.post<NewSecondStepDto>('/auth/second-step/start', {})} onDone={() => void enter()} />
    </Outside>
  )
}

/** The picture for the app, a code as proof that it works, and then the codes for the day the phone is gone. */
export function SetUp({ start, first, onCodes, onDone }: { start: () => Promise<NewSecondStepDto>; first?: NewSecondStepDto; onCodes?: () => void; onDone: () => void }) {
  const begin = useMutation({ mutationFn: start })
  const [code, setCode] = useState('')
  const confirm = useMutation({ mutationFn: () => withoutReports(() => api.post<{ codes: string[] }>('/auth/second-step/confirm', { code })), onSuccess: onCodes })
  const secret = first ?? begin.data
  if (confirm.data) return <RecoveryCodes codes={confirm.data.codes} onDone={onDone} />
  if (!secret) {
    return (
      <>
        <p className="max-w-xl">{s.needsApp}</p>
        {begin.isError && <p role="alert" className="mt-4 text-red">{messageFor(begin.error)}</p>}
        <Button kind="primary" className="mt-6" disabled={begin.isPending} onClick={() => begin.mutate()}>{s.haveApp}</Button>
      </>
    )
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    confirm.mutate()
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6">
      <div>
        <p className="mb-3">{s.scan}</p>
        <QrCode text={secret.address} label={s.picture} />
        <Button kind="quiet" asChild className="mt-2 md:hidden"><a href={secret.address}>{s.openHere}</a></Button>
        <p className="mt-3 text-small text-quiet">{s.orType}</p>
        <p data-testid="key" className="font-semibold tracking-wide break-words tabular-nums">{secret.key.match(/.{4}/g)!.join(' ')}</p>
      </div>
      <CodeField value={code} onChange={setCode} hint={s.codeHint} />
      {confirm.isError && <p role="alert" className="text-red">{messageFor(confirm.error)}</p>}
      <Button type="submit" kind="primary" className="justify-self-start" disabled={confirm.isPending}>{s.confirm}</Button>
    </form>
  )
}

const focusOnce = (element: HTMLElement | null) => element?.focus()

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [kept, setKept] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = codes.join('\n')
  return (
    <div className="grid grid-cols-1 gap-5">
      <div role="status">
        {/* What was in focus is gone. */}
        <h2 ref={focusOnce} tabIndex={-1} className="text-lead font-semibold outline-none">{s.codesTitle}</h2>
        <p className="mt-1 text-quiet">{s.codesBody}</p>
      </div>
      <ul data-testid="codes" className="squares grid grid-cols-2 gap-x-6 gap-y-2 p-5 font-semibold tracking-wide tabular-nums">
        {codes.map((code) => <li key={code}>{code}</li>)}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => null)}>{copied ? s.copied : s.copy}</Button>
        <Button asChild><a download="rappenspalter-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(`${t.app}\n\n${text}\n`)}`}>{s.save}</a></Button>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-green" checked={kept} onChange={(e) => setKept(e.target.checked)} />
        {s.kept}
      </label>
      <Button kind="primary" className="justify-self-start" disabled={!kept} onClick={onDone}>{s.done}</Button>
    </div>
  )
}
