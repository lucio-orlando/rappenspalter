import { useMutation } from '@tanstack/react-query'
import { type Language, LANGUAGES } from '@rappen/core'
import { choose, language, pick } from '../lib/language.ts'
import { t } from '../strings.ts'
import { Section, Select } from './basics.tsx'
import { useToast } from './toast.tsx'

const LanguageSelect = ({ onChoose, disabled = false }: { onChoose: (next: Language) => void; disabled?: boolean }) => (
  <Select aria-label={t.language.title} value={language} disabled={disabled} onChange={(e) => onChoose(e.target.value as Language)}>
    {LANGUAGES.map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
  </Select>
)

/** For somebody the app does not know yet. */
export function PickLanguage({ onLeave }: { onLeave?: () => void }) {
  const leave = (next: Language) => {
    onLeave?.()
    pick(next)
  }
  return <div className="w-36"><LanguageSelect onChoose={leave} /></div>
}

/** For the account of whoever is logged in. */
export function OwnLanguage() {
  const toast = useToast()
  const change = useMutation({ mutationFn: choose, onError: toast.fail })
  return <div className="w-60 max-w-full"><LanguageSelect disabled={change.isPending} onChoose={change.mutate} /></div>
}

export const ChooseLanguage = ({ partner }: { partner: string }) => (
  <Section title={t.language.title}>
    <OwnLanguage />
    <p className="mt-2 text-small text-quiet">{t.language.note(partner)}</p>
  </Section>
)
