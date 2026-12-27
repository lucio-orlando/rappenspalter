import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { withoutReports } from '../lib/activity.ts'
import { api } from '../lib/api.ts'
import { safetyQuery } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Field, Input, messageFor } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { NewPassword, useNewPassword } from '../ui/new-password.tsx'
import { useToast } from '../ui/toast.tsx'
import { CodeField } from './second-step.tsx'

const h = t.household

export function ChangePassword({ needsCode }: { needsCode: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button kind="quiet" onClick={() => setOpen(true)}>{h.changePassword}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={h.changePassword} lead={h.changePasswordBody}>
        <ChangeForm needsCode={needsCode} done={() => setOpen(false)} />
      </Dialog>
    </>
  )
}

function ChangeForm({ needsCode, done }: { needsCode: boolean; done: () => void }) {
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [code, setCode] = useState('')
  const next = useNewPassword()
  const client = useQueryClient()
  const change = useMutation({
    mutationFn: () => withoutReports(() => api.put('/auth/password', { current, next: next.value, code })),
    onSuccess: () => {
      toast.say(h.passwordChanged)
      void client.invalidateQueries({ queryKey: safetyQuery.queryKey })
      done()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (next.check()) change.mutate()
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4">
      <Field label={h.currentPassword}>{(id) => <Input id={id} type="password" autoComplete="current-password" required maxLength={200} value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
      <NewPassword label={h.newPassword} {...next.field} />
      {needsCode && <CodeField value={code} onChange={setCode} label={t.safety.codeOrRecovery} />}
      {change.isError && <p role="alert" className="text-red">{messageFor(change.error)}</p>}
      <Button type="submit" kind="primary" disabled={change.isPending} className="justify-self-start">{h.savePassword}</Button>
    </form>
  )
}
