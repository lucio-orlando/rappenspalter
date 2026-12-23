import { useQuery } from '@tanstack/react-query'
import type { ContractDto } from '@rappen/core'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../lib/api.ts'
import { language } from '../lib/language.ts'
import { LANGUAGES, type Language, letter } from '../lib/letter.ts'
import { meQuery } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Choice, Field } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { useAction } from '../ui/use-action.ts'

const l = t.bills.letterDialog
/** Most companies here write German, so that is where it starts, unless the person reads French or Italian. */
const FIRST: Language = language === 'fr' || language === 'it' ? language : 'de'

/** A cancellation letter from what the contract already says. It exists only in this window. */
export function LetterDialog({ contract, onClose }: { contract: ContractDto | null; onClose: () => void }) {
  return (
    <Dialog open={contract !== null} onClose={onClose} title={l.title(contract?.name ?? '')} lead={contract?.state.state === 'open' ? l.lead(contract.state.cancelBy) : undefined}>
      {contract && <Letter contract={contract} onClose={onClose} />}
    </Dialog>
  )
}

function Letter({ contract, onClose }: { contract: ContractDto; onClose: () => void }) {
  const { data: me } = useQuery(meQuery)
  const act = useAction()
  const write = (next: Language) => letter(next, { contract: contract.name, endDate: contract.endDate, today: me?.today ?? '', name: me?.name ?? '' })
  const [written, setWritten] = useState<Language>(FIRST)
  const [text, setText] = useState(() => write(FIRST))
  const [note, setNote] = useState('')
  const change = (next: string) => {
    setText(next)
    setNote('')
  }
  const copy = () => navigator.clipboard.writeText(text).then(() => setNote(l.copied), () => setNote(l.copyFailed))
  return (
    <div className="grid grid-cols-1 gap-5">
      <Choice label={l.language} value={written} options={LANGUAGES} onChange={(next) => { setWritten(next); change(write(next)) }} />
      <Field label={l.text} hint={l.hint}>
        {(id, hint) => <textarea id={id} aria-describedby={hint} lang={written} rows={14} value={text} onChange={(e) => change(e.target.value)} className="max-h-[45dvh] w-full rounded-sm border border-edge bg-sheet px-3 py-2 leading-relaxed transition-colors hover:border-ink" />}
      </Field>
      {/* On paper there is only the letter. */}
      {createPortal(<pre aria-hidden className="print-only">{text}</pre>, document.body)}
      <p aria-live="polite" className="-my-2 min-h-6 text-small text-quiet">{note}</p>
      <div className="flex flex-wrap gap-3">
        <Button kind="primary" onClick={() => void copy()}>{l.copy}</Button>
        <Button onClick={() => window.print()}>{l.print}</Button>
        <Button kind="quiet" className="ml-auto" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.post(`/bills/contracts/${contract.id}/cancelled`, { cancelled: true }) }, { onSuccess: onClose })}>{l.sent}</Button>
      </div>
    </div>
  )
}
