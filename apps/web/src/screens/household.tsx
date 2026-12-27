import { useQuery } from '@tanstack/react-query'
import { accountsQuery, meQuery, rulesQuery, useCategories } from '../lib/queries.ts'
import { useSetupStep } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button, ErrorNote, ImportFile, Loading, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { OwnLanguage } from '../ui/language.tsx'
import { LookChoice } from '../ui/look.tsx'
import { PrivacyLevels } from '../ui/privacy-levels.tsx'
import { Setting, SettingFold, SettingLink, Settings } from '../ui/settings.tsx'
import { LEVELS } from '../ui/row-dialog.tsx'
import { Invite } from './setup/invite.tsx'

const h = t.household

export function HouseholdScreen() {
  const { data: me } = useQuery(meQuery)
  const accounts = useQuery(accountsQuery)
  const rules = useQuery(rulesQuery)
  const { mains } = useCategories()
  const setup = useSetupStep()
  const partner = me?.partnerName ?? ''
  // The lists have no length yet, so nothing is drawn below them before they do.
  if (!me || accounts.isPending || rules.isPending) {
    return (
      <Loading>
        <Placeholder className="h-9 w-56" />
        <Placeholder className="mt-12 h-80 max-w-3xl" />
        <Placeholder className="mt-14 h-60 max-w-3xl" />
      </Loading>
    )
  }
  return (
    <div className="max-w-3xl">
      <ScreenTitle className="mb-10">{h.titleFor(me.name, partner)}</ScreenTitle>
      {!me.partnerJoined && <div className="mb-14"><Invite partner={partner} /></div>}
      <Section title={h.money}>
        <Settings>
          <Accounts partner={partner} />
          <SettingLink to="/categories" title={t.categories.title} note={t.categories.count(mains.filter((m) => !m.hidden).length)} />
          <Rules />
          <SettingFold title={h.privacy} note={LEVELS.map(([, name]) => name).join(', ')}><PrivacyLevels partner={partner} /></SettingFold>
        </Settings>
      </Section>
      <Section title={h.onlyYou}>
        <Settings>
          <SettingLink to="/safety" title={t.safety.title} note={t.safety.lead} />
          <Setting title={t.language.title}><OwnLanguage /></Setting>
          <Setting title={h.look}><LookChoice /></Setting>
        </Settings>
      </Section>
      <div className="mt-14 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-ink pt-5">
        <p className="text-quiet">{h.signedInAs(me.name)}</p>
        <div className="flex flex-wrap gap-x-6">
          <Button kind="quiet" disabled={setup.isPending} onClick={() => setup.mutate('accounts')}>{t.setup.again}</Button>
        </div>
      </div>
    </div>
  )
}

function Accounts({ partner }: { partner: string }) {
  const { data = [], error, refetch } = useQuery(accountsQuery)
  if (error) return <Setting title={h.accounts}><ErrorNote error={error} onRetry={() => void refetch()} /></Setting>
  if (data.length === 0) return <Setting title={h.accounts} note={h.noAccounts}><ImportFile /></Setting>
  return (
    <SettingFold title={h.accounts} note={data.map((a) => a.name).join(', ')}>
      <ul className="border-t border-rule">
        {data.map((a) => (
          <li key={a.id} className="gap-6 border-b border-rule py-3 md:flex md:items-baseline md:justify-between">
            <div className="min-w-0">
              <p className="font-medium">{a.name}</p>
              <p className="text-small text-quiet">{t.import.kinds[a.kind]}, {a.owner === 'me' ? h.yours : h.ours}</p>
            </div>
            <p className="shrink-0 text-small text-quiet md:text-right">{h.through(a.lastDate)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-quiet">{h.partnerNote(partner)}</p>
    </SettingFold>
  )
}

function Rules() {
  const { data = [], error, refetch } = useQuery(rulesQuery)
  if (error) return <Setting title={h.rules}><ErrorNote error={error} onRetry={() => void refetch()} /></Setting>
  if (data.length === 0) return <Setting title={h.rules} note={h.noRules} />
  return <SettingLink to="/learned" title={h.rules} note={t.learned.count(data.length)} />
}
