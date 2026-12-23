import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { accountsQuery, meQuery, rulesQuery, useCategories } from '../lib/queries.ts'
import { readTheme, setTheme, type Theme } from '../lib/theme.ts'
import { t } from '../strings.ts'
import { Button, Choice, ErrorNote, ImportFile, Loading, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { LEVELS } from '../ui/row-dialog.tsx'
import { useToast } from '../ui/toast.tsx'
import { useAction } from '../ui/use-action.ts'

const h = t.household

export function HouseholdScreen() {
  const { data: me } = useQuery(meQuery)
  const accounts = useQuery(accountsQuery)
  const rules = useQuery(rulesQuery)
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
      <Accounts partner={partner} />
      <Rules partner={partner} />
      <Section title={h.privacy}>
        <dl className="border-t border-rule">
          {LEVELS.map(([level, name]) => (
            <div key={level} className="grid border-b border-rule py-3 md:grid-cols-[10rem_1fr]">
              <dt className="font-semibold">{name}</dt>
              <dd className="text-quiet">{t.privacy.explain(level, partner)}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Look />
      <Logout name={me.name} />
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

function Look() {
  const [theme, choose] = useState<Theme>(readTheme)
  return (
    <Section title={h.look}>
      <Choice hideLabel label={h.look} value={theme} options={(['system', 'light', 'dark'] as const).map((x) => [x, h.themes[x]] as const)} onChange={(next) => { setTheme(next); choose(next) }} />
    </Section>
  )
}

function Logout({ name }: { name: string }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const out = useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: async () => {
      // Leave first: a screen that is still open would ask again for what is being forgotten.
      await navigate({ to: '/login' })
      client.clear()
    },
    onError: toast.fail,
  })
  return (
    <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-ink pt-5">
      <p className="text-quiet">{h.signedInAs(name)}</p>
      <Button disabled={out.isPending} onClick={() => out.mutate()}>{h.logout}</Button>
    </div>
  )
}
