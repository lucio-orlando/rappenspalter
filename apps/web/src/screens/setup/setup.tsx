import { useQuery } from '@tanstack/react-query'
import { type AccountDto, type ForecastDto, type MeDto, SETUP_STEPS, type SetupStep } from '@rappen/core'
import { type FormEvent, useEffect, useState } from 'react'
import { api } from '../../lib/api.ts'
import { accountsQuery, forecastQuery, meQuery } from '../../lib/queries.ts'
import { useSetupStep } from '../../lib/session.ts'
import { t } from '../../strings.ts'
import { AccountForm } from '../../ui/account-form.tsx'
import { Button, Coin, ErrorNote, Loading, Placeholder, ScreenTitle } from '../../ui/basics.tsx'
import { ChooseLanguage, PickLanguage } from '../../ui/language.tsx'
import { Look } from '../../ui/look.tsx'
import { Balance, Salary, usePlan, UsualMonth } from '../../ui/plan-fields.tsx'
import { PrivacyLevels } from '../../ui/privacy-levels.tsx'
import { DropAnywhere } from '../../ui/shell.tsx'
import { StepActions, Steps } from '../../ui/steps.tsx'
import { useAction } from '../../ui/use-action.ts'
import { Importer } from '../import/import.tsx'
import { Invite } from './invite.tsx'
import { Welcome } from './welcome.tsx'

const s = t.setup
const ORDER = ['you', 'partner', ...SETUP_STEPS] as const

interface StepProps {
  me: MeDto
  go: (step: SetupStep | null) => void
  busy: boolean
}

/** From an empty installation to the first month. One question at a time, and every step but the first two can wait. */
export function SetupScreen() {
  // The route has loaded it, or there is nobody yet. Asking again while signed out would only be refused.
  const { data: me } = useQuery({ ...meQuery, enabled: false })
  const [before, setBefore] = useState<'you' | 'partner'>('you')
  const move = useSetupStep()
  const step = me?.setup ?? (me ? 'ready' : before)
  const at = ORDER.indexOf(step)
  const props = me && { me, go: (next: SetupStep | null) => move.mutate(next), busy: move.isPending }
  useEffect(() => {
    document.title = `${s.title} – ${t.app}`
  }, [])
  return (
    <div className="mx-auto flex min-h-dvh max-w-[70rem] flex-col px-5 pb-16 md:px-10">
      <header className="flex items-center justify-between gap-4 pt-4 md:pt-8">
        <p className="flex min-h-11 items-center gap-2 font-bold tracking-tight"><Coin className="size-7" />{t.app}</p>
        {/* Choosing loads the page again, so only before anything is typed. Later it is under Settings. */}
        {step === 'you' && <PickLanguage />}
        {props && step !== 'ready' && <Button kind="quiet" disabled={props.busy} onClick={() => props.go(null)}>{s.leave}</Button>}
      </header>
      <Steps names={ORDER.map((name) => s.steps[name])} at={at} spoken={s.stepOf(at + 1, ORDER.length, s.steps[step])} hint />
      <main className="flex-1 pt-8 md:pt-14">
        {!props ? <Welcome step={before} onStep={setBefore} /> : (
          <div key={step} className="max-w-3xl animate-enter">
            {step === 'accounts' && <Accounts {...props} />}
            {step === 'settings' && <Settings {...props} />}
            {step === 'import' && <FirstFile {...props} />}
            {step === 'salary' && <SalaryStep {...props} />}
            {step === 'ready' && <Ready {...props} />}
          </div>
        )}
      </main>
    </div>
  )
}

function Accounts({ me, go, busy }: StepProps) {
  const { data: accounts, error, refetch } = useQuery(accountsQuery)
  const act = useAction()
  const [adding, setAdding] = useState(false)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!accounts) return <Loading><Placeholder className="h-10 w-96 max-w-full" /><Placeholder className="mt-8 h-64 max-w-md" /></Loading>
  const none = accounts.length === 0
  // Once it is open it stays, with what is typed, also when the partner adds one meanwhile.
  if (none && !adding) setAdding(true)
  const open = adding
  const remove = (account: AccountDto) => act.mutate({ run: () => api.delete(`/accounts/${account.id}`), say: s.removed(account.name) })
  return (
    <>
      <ScreenTitle>{s.accountsTitle}</ScreenTitle>
      <p className="mt-2 max-w-xl text-lead text-quiet">{s.accountsBody(me.partnerName)}</p>
      {!none && (
        <ul className="mt-8 border-t border-rule">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-6 border-b border-rule py-2">
              <div className="min-w-0">
                <p className="font-semibold">{a.name}</p>
                <p className="text-small text-quiet">{t.import.kinds[a.kind]}, {a.owner === 'me' ? t.household.yours : t.household.ours}</p>
              </div>
              {/* With rows in it, an account only goes when its imports are undone. */}
              {a.lastDate === null && <Button kind="quiet" className="shrink-0" aria-label={s.removeOne(a.name)} disabled={act.isPending} onClick={() => remove(a)}>{t.common.remove}</Button>}
            </li>
          ))}
        </ul>
      )}
      {open && <div className="mt-8"><AccountForm startOwner={none ? 'both' : 'me'} onAdded={() => setAdding(false)} /></div>}
      <StepActions>
        <Button kind={open ? 'secondary' : 'primary'} disabled={busy} onClick={() => go('settings')}>{none ? s.later : s.next}</Button>
        {!open && <Button onClick={() => setAdding(true)}>{s.another}</Button>}
      </StepActions>
    </>
  )
}

function Settings({ me, go, busy }: StepProps) {
  return (
    <>
      <ScreenTitle>{s.settingsTitle(me.partnerName)}</ScreenTitle>
      <p className="mt-2 mb-8 max-w-xl text-lead text-quiet">{s.settingsBody(me.partnerName)}</p>
      <PrivacyLevels partner={me.partnerName} />
      <p className="mt-3 max-w-xl text-quiet">{s.settingsHow}</p>
      <div className="mt-12"><ChooseLanguage partner={me.partnerName} /></div>
      <div className="mt-12"><Look /></div>
      <StepActions>
        <Button kind="primary" disabled={busy} onClick={() => go('import')}>{s.next}</Button>
        <Button kind="quiet" disabled={busy} onClick={() => go('accounts')}>{t.common.back}</Button>
      </StepActions>
    </>
  )
}

function FirstFile({ go, busy }: StepProps) {
  const { data: accounts } = useQuery(accountsQuery)
  const hasRows = accounts?.some((a) => a.lastDate !== null)
  // The summary of an import has its own way on.
  const [isDone, setDone] = useState(false)
  return (
    <>
      <ScreenTitle>{s.importTitle}</ScreenTitle>
      <ol className="mt-4 max-w-xl list-decimal space-y-2 pl-6 text-quiet marker:font-semibold marker:text-ink">
        {s.importHow.map((line) => <li key={line}>{line}</li>)}
      </ol>
      <Importer onDone={() => go('salary')} onResult={setDone} />
      <StepActions>
        {!isDone && <Button disabled={busy} onClick={() => go('salary')}>{hasRows ? s.goOn : s.later}</Button>}
        <Button kind="quiet" disabled={busy} onClick={() => go('settings')}>{t.common.back}</Button>
      </StepActions>
      <DropAnywhere />
    </>
  )
}

/** After the first file, because then the app can offer the salary and the usual month it found. */
function SalaryStep(props: StepProps) {
  const { data, error, refetch } = useQuery(forecastQuery)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data) return <Loading><Placeholder className="h-10 w-96 max-w-full" /><Placeholder className="mt-8 h-64 max-w-md" /></Loading>
  return <SalaryForm data={data} {...props} />
}

function SalaryForm({ data, me, go, busy }: StepProps & { data: ForecastDto }) {
  const act = useAction()
  const { plan, set, setPerson, mark, changed, readable } = usePlan(data)
  const person = data.people.find((p) => p.id === me.id)!
  const own = plan.people.find((p) => p.id === me.id)!
  const nothing = readable && !changed && own.salary === null
  const next = (event: FormEvent) => {
    event.preventDefault()
    if (!changed) return go('ready')
    act.mutate({ run: () => api.put('/forecast', plan) }, { onSuccess: () => go('ready') })
  }
  return (
    <form onSubmit={next}>
      <ScreenTitle>{s.salaryTitle}</ScreenTitle>
      <p className="mt-2 max-w-xl text-lead text-quiet">{s.salaryBody(me.partnerName)}</p>
      <div className="mt-8 grid max-w-md gap-7">
        <Salary person={person} own={own} onChange={(patch) => setPerson(me.id, patch)} onUnreadable={mark(me.id)} />
        <UsualMonth data={data} plan={plan} set={set} mark={mark} />
        <Balance data={data} plan={plan} set={set} mark={mark} />
      </div>
      <StepActions>
        <Button type="submit" kind={nothing ? 'secondary' : 'primary'} disabled={busy || act.isPending || !readable}>{nothing ? s.later : s.next}</Button>
        <Button kind="quiet" disabled={busy} onClick={() => go('import')}>{t.common.back}</Button>
      </StepActions>
    </form>
  )
}

function Ready({ me, go, busy }: StepProps) {
  return (
    <>
      <ScreenTitle>{s.readyTitle(me.name)}</ScreenTitle>
      <p className="mt-2 max-w-xl text-lead text-quiet">{s.readyBody}</p>
      <ol className="mt-8 border-t border-rule">
        {s.routine.map(([what, how], i) => (
          <li key={what} className="grid grid-cols-[2rem_1fr] border-b border-rule py-3">
            <span aria-hidden className="font-semibold text-green tabular-nums">{i + 1}</span>
            <div><p className="font-semibold">{what}</p><p className="text-quiet">{how}</p></div>
          </li>
        ))}
      </ol>
      {!me.partnerJoined && <div className="mt-12"><Invite partner={me.partnerName} beforeLeaving={() => api.put('/setup/step', { step: null })} /></div>}
      <StepActions>
        <Button kind="primary" disabled={busy} onClick={() => go(null)}>{s.finish}</Button>
        <Button kind="quiet" disabled={busy} onClick={() => go('salary')}>{t.common.back}</Button>
      </StepActions>
    </>
  )
}
