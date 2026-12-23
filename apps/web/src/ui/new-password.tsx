import { PASSWORD_MINIMUM } from '@rappen/core'
import { useState } from 'react'
import { t } from '../strings.ts'
import { Field, Input } from './basics.tsx'

/** Shown on request instead of typed twice. */
export function NewPassword({ label = t.login.password, value, onChange, tooShort }: { label?: string; value: string; onChange: (value: string) => void; tooShort: boolean }) {
  const [shown, setShown] = useState(false)
  const hint = t.setup.passwordHint(PASSWORD_MINIMUM)
  return (
    <div>
      <Field label={label} hint={hint} error={tooShort ? hint : null}>
        {(id, note) => <Input id={id} type={shown ? 'text' : 'password'} autoComplete="new-password" required maxLength={200} aria-describedby={note} aria-invalid={tooShort} value={value} onChange={(e) => onChange(e.target.value)} />}
      </Field>
      <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 accent-green" checked={shown} onChange={(e) => setShown(e.target.checked)} />
        {t.setup.showPassword}
      </label>
    </div>
  )
}
export const isTooShort = (password: string) => password.length < PASSWORD_MINIMUM
