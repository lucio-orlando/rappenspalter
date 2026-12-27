import type { FormEvent } from 'react'
import { useState } from 'react'
import { t } from '../strings.ts'
import { Button, Field, Input, messageFor } from '../ui/basics.tsx'
import { CodeField } from './second-step.tsx'

export interface Proof { password: string; code: string }

/** The password, and the phone if there is one: an open screen is not enough for what comes next. */
export function Prove({ body = t.safety.prove, needsCode, busy, error, onProof, next = t.setup.next, danger = false }: { body?: string; needsCode: boolean; busy: boolean; error: unknown; onProof: (proof: Proof) => void; next?: string; danger?: boolean }) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onProof({ password, code })
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4">
      <p className="text-quiet">{body}</p>
      <Field label={t.household.currentPassword}>{(id) => <Input id={id} type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      {needsCode && <CodeField value={code} onChange={setCode} label={t.safety.codeOrRecovery} />}
      {error ? <p role="alert" className="text-red">{messageFor(error)}</p> : null}
      <Button type="submit" kind={danger ? 'danger' : 'primary'} disabled={busy} className="justify-self-start">{next}</Button>
    </form>
  )
}
