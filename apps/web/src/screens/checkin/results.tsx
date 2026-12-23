import type { CheckInDto } from '@rappen/core'
import { t } from '../../strings.ts'
import { Button, cx, Money, ScreenTitle, Section } from '../../ui/basics.tsx'
import { StepActions } from '../../ui/steps.tsx'
import type { StepProps } from './check-in.tsx'

const c = t.checkIn
type Purchase = NonNullable<CheckInDto['results']>['purchases'][number]

export function Results({ data, partner, go, busy }: StepProps) {
  const results = data.results
  if (!results) return null
  const both = (score: number) => results.purchases.filter((p) => p.mine === score && p.partner === score)
  const yes = both(2)
  const no = both(0)
  const meh = both(1)
  const talk = results.purchases.filter((p) => p.mine !== p.partner)
  const clear = results.verdicts.filter((v) => v.verdict !== 'talk')
  const differ = results.verdicts.filter((v) => v.verdict === 'talk').map((v) => v.name)
  const same = results.purchases.filter((p) => p.mine === p.partner).length
  return (
    <div className="max-w-4xl">
      <ScreenTitle className="!text-[clamp(2.250rem,1.6rem+2.6vw,3.500rem)] !leading-[1.02] !tracking-[-0.03em]">{c.agreement(same, results.purchases.length)}</ScreenTitle>
      <p className="mt-3 text-lead text-quiet">{c.resultsKept(results.kept, data.month)}</p>
      <div className="mt-10">
        <Group title={c.talk} purchases={talk} partner={partner} scores />
        <Group title={c.agreeNo} purchases={no} partner={partner} />
        <Group title={c.agreeYes} purchases={yes} partner={partner} />
        <Group title={c.agreeMeh} purchases={meh} partner={partner} />
      </div>
      {results.verdicts.length > 0 && (
        <Section title={c.verdictsTitle}>
          {clear.length > 0 && <dl className="border-t border-rule">
            {clear.map((v) => (
              <div key={v.name} className="grid border-b border-rule py-2.5 md:grid-cols-[14rem_1fr]">
                <dt className="font-semibold">{v.name}</dt>
                <dd className={v.verdict === 'cut' ? 'text-ochre' : 'text-green'}>{c.verdict[v.verdict]}</dd>
              </div>
            ))}
          </dl>}
          {differ.length > 0 && <p className="mt-3 text-quiet">{c.differ(differ)}</p>}
        </Section>
      )}
      <StepActions><Button kind="primary" disabled={busy} onClick={() => go('goal')}>{c.toGoal}</Button></StepActions>
    </div>
  )
}

function Group({ title, purchases, partner, scores }: { title: string; purchases: Purchase[]; partner: string; scores?: boolean }) {
  if (purchases.length === 0) return null
  return (
    <Section title={title} className="!mt-10 first:!mt-0">
      <ul className="border-t border-rule">
        {purchases.map(({ row, mine, partner: theirs }) => (
          <li key={row.id} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 border-b border-rule py-3 md:grid-cols-[1fr_16rem_7rem]">
            <span className="font-medium">{row.merchantName}</span>
            {scores && (
              <span className="order-last col-span-2 grid grid-cols-[6.500rem_1fr] md:order-none md:col-span-1">
                <Answer who={c.you} score={mine} />
                <Answer who={partner} score={theirs} />
              </span>
            )}
            <span className={cx('text-right text-quiet', !scores && 'md:col-start-3')}><Money amount={-row.amount} exact /></span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

const Answer = ({ who, score }: { who: string; score: number | null }) => (
  <span className="flex items-center gap-2 whitespace-nowrap">
    <span className="text-quiet">{who}</span>
    <span className={cx('font-semibold', score === 2 ? 'text-green' : score === 0 ? 'text-ochre' : '')}>{score === null ? '–' : c.answer[score]}</span>
  </span>
)
