import { t } from '../strings.ts'
import { Tabs } from './tabs.tsx'

/** Three ways to look ahead: how it goes on, what is saved for, and what if something changed. */
export function AheadTabs({ active }: { active: 'forecast' | 'goals' | 'whatIf' }) {
  return <Tabs label={t.nav.ahead} tabs={[{ to: '/ahead', name: t.ahead.tab, active: active === 'forecast' }, { to: '/goals', name: t.goals.tab, active: active === 'goals' }, { to: '/what-if', name: t.whatIf.title, active: active === 'whatIf' }]} />
}
