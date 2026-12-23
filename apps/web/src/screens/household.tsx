import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { api } from '../lib/api.ts'
import { accountsQuery, meQuery, rulesQuery, useCategories } from '../lib/queries.ts'
import { useSetupStep } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button, ErrorNote, ImportFile, Loading, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { ChooseLanguage } from '../ui/language.tsx'
import { Look } from '../ui/look.tsx'
import { PrivacyLevels } from '../ui/privacy-levels.tsx'
import { useAction } from '../ui/use-action.ts'
import { ChangePassword } from './change-password.tsx'
import { Invite } from './setup/invite.tsx'

const h = t.household

export function HouseholdScreen() {
  const { data: me } = useQuery(meQuery)
  const accounts = useQuery(accountsQuery)
  const rules = useQuery(rulesQuery)
  const setup = useSetupStep()
  const partner = me?.partnerName ?? ''
  // The lists have no length yet, so nothing is drawn below them before they do.
  if (!me || accounts.isPending || rules.isPending) {
    return (
      <Loading>
        <Placeholder className="h-9 w-56" />
        <Placeholder className="mt-12 h-48 max-w-3xl" />
        <Placeholder className="mt-14 h-80 max-w-3xl" />
      </Loading>
    )
  }
  return (
    <div className="max-w-3xl">
      <ScreenTitle className="mb-10">{h.titleFor(me.name, partner)}</ScreenTitle>
      {!me.partnerJoined && <div className="mb-14"><Invite partner={partner} /></div>}
      <Accounts partner={partner} />
      <Categories />
      <Rules partner={partner} />
      <Section title={h.privacy}>
        <PrivacyLevels partner={partner} />
      </Section>
      <ChooseLanguage partner={partner} />
      <Look />
      <div className="mt-14 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-ink pt-5">
        <p className="text-quiet">{h.signedInAs(me.name)}</p>
        <div className="flex flex-wrap gap-x-6">
          <ChangePassword />
          <Button kind="quiet" disabled={setup.isPending} onClick={() => setup.mutate('accounts')}>{t.setup.again}</Button>
        </div>
      </div>
    </div>
  )
}

function Accounts({ partner }: { partner: string }) {
  const { data, error, refetch } = useQuery(accountsQuery)
  return (
    <Section title={h.accounts}>
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : !data ? null : data.length === 0 ? <div><p className="mb-4 text-quiet">{h.noAccounts}</p><ImportFile /></div> : (
        <ul className="border-t border-rule">
          {data.map((a) => (
            <li key={a.id} className="gap-6 border-b border-rule py-3 md:flex md:items-baseline md:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">{a.name}</p>
                <p className="text-small text-quiet">{t.import.kinds[a.kind]}, {a.owner === 'me' ? h.yours : h.ours}</p>
              </div>
              <p className="shrink-0 text-small md:text-right text-quiet">{h.through(a.lastDate)}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-small text-quiet">{h.partnerNote(partner)}</p>
    </Section>
  )
}

function Categories() {
  const { mains } = useCategories()
  return (
    <Section title={t.categories.title}>
      <p className="mb-3 text-quiet">{t.categories.count(mains.filter((m) => !m.hidden).length)}</p>
      <Button asChild><Link to="/categories">{t.categories.change}</Link></Button>
    </Section>
  )
}

function Rules({ partner }: { partner: string }) {
  const { data, error, refetch } = useQuery(rulesQuery)
  const { name } = useCategories()
  const act = useAction()
  return (
    <Section title={h.rules} aside={h.rulesLead}>
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} /> : !data ? null : data.length === 0 ? <p className="text-quiet">{h.noRules}</p> : (
        <ul className="border-t border-rule">
          {data.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-6 border-b border-rule py-1.5">
              <p className="min-w-0">
                <span className="font-medium">{r.merchantName}</span>{' '}
                <span className="text-quiet">{h.ruleTo(name(r.categoryId))}{(r.minAmount !== null || r.maxAmount !== null) && `, ${h.ruleRange(r.minAmount, r.maxAmount)}`}</span>
              </p>
              {r.mine ? <Button kind="quiet" className="shrink-0" aria-label={h.forgetOne(r.merchantName)} disabled={act.isPending} onClick={() => act.mutate({ run: () => api.delete(`/rules/${r.id}`), say: h.forgotten })}>{h.forget}</Button> : <span className="flex min-h-11 shrink-0 items-center text-small text-quiet">{h.ruleBy(partner)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
