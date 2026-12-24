import { t } from '../strings.ts'
import { Tabs } from './tabs.tsx'

export function SpendingTabs({ active }: { active: 'all' | 'trends' | 'tags' | 'shared' }) {
  return <Tabs label={t.nav.spending} tabs={[{ to: '/rows', search: { type: 'spending' }, name: t.tags.all, active: active === 'all' }, { to: '/trends', name: t.trends.title, active: active === 'trends' }, { to: '/tags', name: t.tags.title, active: active === 'tags' }, { to: '/shared-costs', name: t.shared.title, active: active === 'shared' }]} />
}
