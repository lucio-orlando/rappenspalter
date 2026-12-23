import type { ForecastDto, PlanInput } from '@rappen/core'
import { type ReactNode, useState } from 'react'
import { t } from '../strings.ts'
import { Button, Choice, Field } from './basics.tsx'
import { MoneyInput } from './money-input.tsx'

const a = t.ahead
type Person = PlanInput['people'][number]

const planOf = ({ people, otherIncome, spending, balance }: ForecastDto): PlanInput => ({ people: people.map(({ id, salary, payments }) => ({ id, salary, payments })), otherIncome, spending, balance })

/** What two people enter to look ahead, on its own screen and in the setup. */
export function usePlan(data: ForecastDto) {
  const [plan, setPlan] = useState(() => planOf(data))
  const [unreadable, setUnreadable] = useState<ReadonlySet<string>>(new Set())
  return {
    plan,
    set: (patch: Partial<PlanInput>) => setPlan((old) => ({ ...old, ...patch })),
    setPerson: (id: string, patch: Partial<Person>) => setPlan((old) => ({ ...old, people: old.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
    mark: (field: string) => (isBad: boolean) => setUnreadable((old) => {
      const next = new Set(old)
      if (isBad) next.add(field)
      else next.delete(field)
      return next
    }),
    changed: JSON.stringify(plan) !== JSON.stringify(planOf(data)),
    readable: unreadable.size === 0,
  }
}

export function Salary({ person, own, onChange, onUnreadable }: { person: ForecastDto['people'][number]; own: Person; onChange: (patch: Partial<Person>) => void; onUnreadable: (isBad: boolean) => void }) {
  return (
    <div className="grid gap-3 border-b border-rule pb-6">
      <Amount label={a.salary(person.name)} amount={own.salary} onAmount={(salary) => onChange({ salary })} onUnreadable={onUnreadable}>
        {(put) => own.salary === null && person.sources.slice(0, 2).map((s) => (
          <Button key={`${s.name}${s.amount}`} kind="quiet" className="justify-self-start text-left text-small" onClick={() => put(s.amount)}>{a.use(s.amount, s.name)}</Button>
        ))}
      </Amount>
      <Choice label={a.payments(person.name)} value={String(own.payments) as '12' | '13'} options={[['12', '12'], ['13', '13']]} onChange={(n) => onChange({ payments: n === '13' ? 13 : 12 })} />
    </div>
  )
}

type PartProps = { data: ForecastDto } & Pick<ReturnType<typeof usePlan>, 'plan' | 'set' | 'mark'>

export const UsualMonth = ({ data: { usual }, plan, set, mark }: PartProps) => (
  <Amount label={a.spending} hint={usual.spending === null ? a.spendingNeeded : a.spendingUsual(usual.spending, usual.months)} amount={plan.spending} onAmount={(spending) => set({ spending })} onUnreadable={mark('spending')} />
)

export const Balance = ({ data, plan, set, mark }: PartProps) => (
  <Amount label={a.balance} hint={data.balanceDate && plan.balance === data.balance ? a.balanceDate(data.balanceDate) : a.balanceHint} mayBeNegative amount={plan.balance} onAmount={(balance) => set({ balance })} onUnreadable={mark('balance')} />
)

/** An amount that may stay empty. What cannot be read counts as empty, and the field says so. */
export function Amount({ label, hint, amount, onAmount, onUnreadable, mayBeNegative = false, children }: { label: string; hint?: string; amount: number | null; onAmount: (amount: number | null) => void; onUnreadable: (isBad: boolean) => void; mayBeNegative?: boolean; children?: (put: (amount: number) => void) => ReactNode }) {
  const [isBad, setIsBad] = useState(false)
  const [version, setVersion] = useState(0)
  const report = (next: boolean) => {
    setIsBad(next)
    onUnreadable(next)
  }
  return (
    <>
      <Field label={label} hint={hint} error={isBad ? a.unreadable : null}>
        {(id, note) => (
          <MoneyInput key={version} id={id} aria-describedby={note} aria-invalid={isBad} amount={amount} onAmount={(next, isEmpty) => {
            const usable = next !== null && (mayBeNegative || next >= 0) && Math.abs(next) <= 2_000_000_000
            report(!usable && !isEmpty)
            onAmount(usable ? next : null)
          }} />
        )}
      </Field>
      {children?.((next) => {
        report(false)
        onAmount(next)
        setVersion(version + 1)
      })}
    </>
  )
}
