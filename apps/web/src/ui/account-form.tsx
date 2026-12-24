import { useMutation } from '@tanstack/react-query'
import { type AccountDto, isIban } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Choice, Field, Input, Options } from './basics.tsx'

const KINDS = ['BANK', 'CARD', 'SAVINGS'] as const

/** A new account. The IBAN is asked for unless a file has already told it. */
export function AccountForm({ known, startOwner = 'me', onAdded }: { known?: { iban: string | null }; startOwner?: AccountDto['owner']; onAdded: (account: AccountDto) => void }) {
  const refresh = useRefreshLedger()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountDto['kind'] | null>(null)
  const [tried, setTried] = useState(false)
  const [owner, setOwner] = useState(startOwner)
  const [typed, setTyped] = useState('')
  const [wrongIban, setWrongIban] = useState(false)
  const asksIban = !known && kind !== null && kind !== 'CARD'
  const create = useMutation({
    mutationFn: () => api.post<AccountDto>('/accounts', { name, kind, owner, iban: known ? known.iban : (asksIban && typed.trim()) || null }),
    onSuccess: async (account) => {
      await refresh()
      onAdded(account)
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    setTried(true)
    if (!kind) return
    const wrong = asksIban && typed.trim() !== '' && !isIban(typed)
    setWrongIban(wrong)
    if (!wrong) create.mutate()
  }
  return (
    <form onSubmit={submit} className="grid max-w-md gap-4">
      <Field label={t.import.accountName}>{(id) => <Input id={id} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      {/* Without a proposal: a card that passes for a bank account counts every purchase twice, or as money received. */}
      <div>
        <Options label={t.import.accountKind} value={kind} options={KINDS.map((value) => ({ value, name: t.import.kinds[value] }))} onChange={setKind} />
        {tried && !kind && <p role="alert" className="mt-1 text-small text-red">{t.import.chooseKind}</p>}
      </div>
      <Choice label={t.import.accountOwner} value={owner} onChange={setOwner} options={[['me', t.import.owners.me], ['both', t.import.owners.both]]} />
      {asksIban && (
        <Field label={t.setup.iban} hint={t.setup.ibanHint} error={wrongIban ? t.setup.ibanWrong : null}>
          {(id, note) => <Input id={id} maxLength={42} autoComplete="off" spellCheck={false} aria-describedby={note} aria-invalid={wrongIban} value={typed} onChange={(e) => { setTyped(e.target.value); setWrongIban(false) }} />}
        </Field>
      )}
      {create.isError && <p role="alert" className="text-red">{t.import.accountExists}</p>}
      <Button type="submit" kind="primary" className="justify-self-start" disabled={create.isPending}>{t.import.createAccount}</Button>
    </form>
  )
}
