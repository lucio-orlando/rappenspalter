import { PASSWORD_MINIMUM } from '@rappen/core'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { loginOptionsQuery } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Field, Input } from './basics.tsx'

/** A new password while it is typed. A server asks for a longer one. */
export function useNewPassword() {
  const { data } = useQuery({ ...loginOptionsQuery, staleTime: Infinity })
  const [value, setValue] = useState('')
  const [tried, setTried] = useState(false)
  const minimum = data?.passwordMinimum ?? PASSWORD_MINIMUM
  const isTooShort = value.length < minimum
  return {
    value,
    options: data,
    /** Says what is missing from now on. True when it can be sent. */
    check: () => {
      setTried(true)
      return !isTooShort
    },
    field: { value, onChange: setValue, minimum, isServer: data?.server ?? false, tooShort: tried && isTooShort },
  }
}

/** Shown on request instead of typed twice. */
export function NewPassword({ label = t.login.password, value, onChange, minimum, isServer, tooShort, refused = null }: { label?: string; refused?: string | null } & ReturnType<typeof useNewPassword>['field']) {
  const [shown, setShown] = useState(false)
  const short = t.setup.passwordHint(minimum)
  return (
    <div>
      <Field label={label} hint={isServer ? `${short} ${t.setup.passwordIdea}` : short} error={tooShort ? short : refused}>
        {(id, note) => <Input id={id} type={shown ? 'text' : 'password'} autoComplete="new-password" required maxLength={200} aria-describedby={note} aria-invalid={tooShort || refused !== null} value={value} onChange={(e) => onChange(e.target.value)} />}
      </Field>
      <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center gap-3">
        <input type="checkbox" className="size-5 accent-green" checked={shown} onChange={(e) => setShown(e.target.checked)} />
        {t.setup.showPassword}
      </label>
    </div>
  )
}
