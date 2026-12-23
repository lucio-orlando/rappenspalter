import { Link } from '@tanstack/react-router'
import { cx } from './basics.tsx'

export interface Tab {
  to: string
  search?: Record<string, string>
  name: string
  active: boolean
}

/** Screens that belong together, under one entry of the navigation. Where the names do not fit, they wrap. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="mb-8 flex flex-wrap gap-x-7 border-b border-rule">
      {tabs.map(({ to, search, name, active }) => (
        <Link key={to} to={to} {...(search ? { search } : {})} aria-current={active ? 'page' : undefined} className={cx('-mb-px inline-flex min-h-11 min-w-11 items-center border-b-4 transition-colors', active ? 'border-green font-semibold' : 'border-transparent text-quiet hover:text-ink')}>{name}</Link>
      ))}
    </nav>
  )
}
