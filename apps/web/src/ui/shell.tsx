import { useQuery } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { type ReactNode, useEffect, useState } from 'react'
import { meQuery, monthsQuery } from '../lib/queries.ts'
import { handOver } from '../lib/dropped-files.ts'
import { useLogout } from '../lib/session.ts'
import { useToast } from './toast.tsx'
import { t } from '../strings.ts'
import { Coin, cx } from './basics.tsx'

/** Drop files anywhere, on any screen. */
function useDropAnywhere() {
  const navigate = useNavigate()
  const [over, setOver] = useState(false)
  useEffect(() => {
    let depth = 0
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files')
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      depth++
      setOver(true)
    }
    const leave = (event: DragEvent) => {
      if (hasFiles(event) && --depth <= 0) setOver(false)
    }
    const move = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault()
    }
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      depth = 0
      setOver(false)
      handOver([...event.dataTransfer!.files])
      // The check-in and the setup have their own import step and stay where they are.
      if (!/^\/(check-in|setup)/.test(location.pathname)) void navigate({ to: '/import' })
    }
    const events = { dragenter: enter, dragleave: leave, dragover: move, drop } as const
    for (const [name, handler] of Object.entries(events)) window.addEventListener(name, handler as EventListener)
    return () => {
      for (const [name, handler] of Object.entries(events)) window.removeEventListener(name, handler as EventListener)
    }
  }, [navigate])
  return over
}

const Marker = () => <span aria-hidden className="absolute -top-px left-1/2 h-1 w-8 -translate-x-1/2 bg-green lg:top-1/2 lg:left-0 lg:size-2.5 lg:translate-x-0 lg:-translate-y-1/2" />

function NavItem({ to, params, search, active, children }: { to: string; params?: Record<string, string>; search?: Record<string, string>; active: boolean; children: ReactNode }) {
  return (
    <Link
      to={to}
      {...(params ? { params } : {})}
      {...(search ? { search } : {})}
      aria-current={active ? 'page' : undefined}
      className={cx(
        'relative flex min-h-14 min-w-11 flex-auto items-center justify-center text-small transition-colors duration-150 lg:min-h-11 lg:flex-none lg:justify-start lg:pl-6 lg:text-body',
        active ? 'font-bold text-ink' : 'font-medium text-quiet hover:text-ink',
      )}
    >
      {active && <Marker />}
      {children}
    </Link>
  )
}

export function DropAnywhere() {
  const over = useDropAnywhere()
  return (
    over && (
      <div aria-hidden className="squares fixed inset-3 z-50 grid animate-fade place-items-center bg-paper outline-2 outline-green">
        <p className="bg-paper px-6 py-3 text-title font-semibold tracking-tight">{t.import.drop}</p>
      </div>
    )
  )
}

const SIDE_ITEM = 'relative flex whitespace-nowrap min-h-11 min-w-11 items-center justify-center px-2 text-small transition-colors duration-150 last:-mr-2 lg:justify-start lg:pl-6 lg:text-body'

const Lock = () => (
  <svg aria-hidden viewBox="0 0 20 20" className="size-5 lg:hidden" fill="none" stroke="currentColor" strokeWidth="1.75">
    <rect x="4" y="9" width="12" height="8" />
    <path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" />
  </svg>
)

function Logout() {
  const out = useLogout()
  return (
    <button type="button" disabled={out.isPending} onClick={() => out.mutate()} className={cx(SIDE_ITEM, 'cursor-pointer font-medium text-quiet hover:text-ink')}>
      {t.nav.logout}
    </button>
  )
}

/** What somebody should know wherever they are, with the way to the page that says more. */
function Notices() {
  const { data: me } = useQuery(meQuery)
  const notices = [me?.backup?.late && t.safety.backupLate, me?.oldCodes && t.safety.oldCodes].filter((text) => !!text)
  return notices.map((text) => (
    <p key={text as string} role="status" className="mb-8 max-w-3xl border-l-4 border-ochre pl-4">
      {text} <Link to="/safety" className="inline-flex min-h-11 items-center underline underline-offset-4 md:min-h-0">{t.safety.title}</Link>
    </p>
  ))
}

export function Shell() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  const { data: months } = useQuery(monthsQuery)
  const place = [['/year', t.year.title], ['/import', t.nav.import], ['/household', t.nav.household], ['/safety', t.safety.title], ['/categories', t.categories.title], ['/learned', t.household.rules], ['/review', t.nav.review], ['/savings', t.nav.savings], ['/bills', t.nav.bills], ['/ahead', t.nav.ahead], ['/goals', t.goals.title], ['/what-if', t.whatIf.title], ['/rows', t.nav.spending], ['/trends', t.trends.title], ['/tags', t.tags.title], ['/shared-costs', t.shared.title]].find(([start]) => path.startsWith(start!))?.[1] ?? t.nav.month
  useEffect(() => {
    document.title = `${place} – ${t.app}`
  }, [place])
  const { leave } = useToast()
  useEffect(leave, [leave, path])
  const at = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`)
  // Categories and what the app has learned are pages of the household.
  const isHere = (to: string) => at(to) || (to === '/household' && (at('/categories') || at('/learned')))
  const main = [
    { to: months?.latest ? '/month/$month' : '/', params: months?.latest ? { month: months.latest } : undefined, label: t.nav.month, active: path === '/' || at('/month') || at('/year') },
    { to: '/rows', search: { type: 'spending' as const }, label: t.nav.spending, active: at('/rows') || at('/trends') || at('/tags') || at('/shared-costs') },
    { to: '/review', label: t.nav.review, active: at('/review') },
    { to: '/savings', label: t.nav.savings, active: at('/savings') },
    { to: '/bills', label: t.nav.bills, active: at('/bills') },
    { to: '/ahead', label: t.nav.ahead, active: at('/ahead') || at('/goals') || at('/what-if') },
  ]
  return (
    <div className="mx-auto max-w-[85rem] lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#content" className="sr-only z-50 bg-ink px-4 py-3 text-paper focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        {t.nav.skip}
      </a>
      <header className="flex items-center justify-between px-5 pt-4 md:px-10 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:items-stretch lg:justify-start lg:px-8 lg:pt-10 lg:pb-8">
        <Link to="/" className="-ml-1 flex min-h-11 min-w-11 items-center gap-2 font-bold tracking-tight">
          <Coin className="size-7" />
          {/* On a phone the coin stands for the name, so that Log out fits next to it. */}
          <span className="max-[29rem]:sr-only">{t.app}</span>
        </Link>
        <nav aria-label={t.nav.main} className="fixed inset-x-0 bottom-0 z-20 flex border-t border-rule bg-paper pb-[env(safe-area-inset-bottom)] lg:static lg:mt-10 lg:flex-col lg:border-0 lg:pb-0">
          {main.map((item) => (
            <NavItem key={item.label} to={item.to} {...(item.params ? { params: item.params } : {})} {...(item.search ? { search: item.search } : {})} active={item.active}>
              {item.label}
            </NavItem>
          ))}
        </nav>
        <div className="flex gap-1 lg:mt-auto lg:flex-col">
          {[
            { to: '/import', label: t.nav.import },
            { to: '/household', label: t.nav.household },
            { to: '/safety', label: t.nav.safety, icon: <Lock /> },
          ].map(({ to, label, icon }) => (
            <Link key={to} to={to} aria-current={at(to) ? 'page' : undefined} className={cx(SIDE_ITEM, isHere(to) ? 'font-bold text-ink' : 'font-medium text-quiet hover:text-ink')}>
              {isHere(to) && <span className="hidden lg:block"><Marker /></span>}
              {/* On a phone there is room for a picture only. */}
              {icon}
              <span className={cx(icon && 'max-lg:sr-only')}>{label}</span>
            </Link>
          ))}
          <Logout />
        </div>
      </header>
      <main id="content" className="min-w-0 px-5 pt-6 pb-32 md:px-10 md:pt-10 lg:pt-12 lg:pb-24">
        {!at('/safety') && <Notices />}
        <Outlet />
      </main>
      <DropAnywhere />
    </div>
  )
}
