import { t } from '../strings.ts'
import { Tabs } from './tabs.tsx'

/** Two ways to look ahead: how it goes on, and what if something changed. */
export function AheadTabs({ active }: { active: 'forecast' | 'whatIf' }) {
  return <Tabs label={t.nav.ahead} tabs={[{ to: '/ahead', name: t.ahead.tab, active: active === 'forecast' }, { to: '/what-if', name: t.whatIf.title, active: active === 'whatIf' }]} />
}
