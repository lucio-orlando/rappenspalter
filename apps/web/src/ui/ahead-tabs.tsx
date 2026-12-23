import { Link } from '@tanstack/react-router'
import { t } from '../strings.ts'
import { cx } from './basics.tsx'

/** Two ways to look ahead: how it goes on, and what if something changed. */
export function AheadTabs({ active }: { active: 'forecast' | 'whatIf' }) {
  const tab = (to: '/ahead' | '/what-if', name: string, isActive: boolean) => (
    <Link to={to} aria-current={isActive ? 'page' : undefined} className={cx('-mb-px inline-flex min-h-11 min-w-11 items-center border-b-4 transition-colors', isActive ? 'border-green font-semibold' : 'border-transparent text-quiet hover:text-ink')}>{name}</Link>
  )
  return (
    <nav aria-label={t.nav.ahead} className="mb-8 flex gap-x-7 border-b border-rule">
      {tab('/ahead', t.ahead.tab, active === 'forecast')}
      {tab('/what-if', t.whatIf.title, active === 'whatIf')}
    </nav>
  )
}
