import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, createRoute, createRouter, Link, Outlet, redirect } from '@tanstack/react-router'
import { isMonth, isPlainDate, type SessionStateDto, LARGEST_AMOUNT } from '@rappen/core'
import { api, ApiError } from './lib/api.ts'
import { loginOptionsQuery, meQuery, monthsQuery, type RowSearch } from './lib/queries.ts'
import { AheadScreen } from './screens/ahead.tsx'
import { CheckInScreen } from './screens/checkin/check-in.tsx'
import { BillsScreen } from './screens/bills.tsx'
import { CategoriesScreen } from './screens/categories.tsx'
import { GoalsScreen } from './screens/goals.tsx'
import { HouseholdScreen } from './screens/household.tsx'
import { ImportScreen } from './screens/import/import.tsx'
import { LearnedScreen } from './screens/learned.tsx'
import { LoginScreen } from './screens/login.tsx'
import { NoData, OverviewScreen } from './screens/overview.tsx'
import { ReviewScreen } from './screens/review/review.tsx'
import { RowsScreen } from './screens/rows.tsx'
import { ForgotScreen, ResetScreen } from './screens/reset.tsx'
import { SafetyScreen } from './screens/safety.tsx'
import { SavingsScreen } from './screens/savings.tsx'
import { SecondStepScreen } from './screens/second-step.tsx'
import { SharedCostsScreen } from './screens/shared-costs.tsx'
import { JoinScreen } from './screens/setup/join.tsx'
import { SetupScreen } from './screens/setup/setup.tsx'
import { TagScreen } from './screens/tag.tsx'
import { TagsScreen } from './screens/tags.tsx'
import { TrendsScreen } from './screens/trends.tsx'
import { WhatIfScreen } from './screens/what-if.tsx'
import { YearScreen } from './screens/year.tsx'
import { takeResetToken } from './lib/session.ts'
import { t } from './strings.ts'
import { Button, Empty } from './ui/basics.tsx'
import { Shell } from './ui/shell.tsx'
import { StillThere } from './ui/still-there.tsx'

const root = createRootRouteWithContext<{ client: QueryClient }>()({
  component: () => (
    <>
      <Outlet />
      <StillThere />
    </>
  ),
  notFoundComponent: () => (
    <main className="p-6 md:p-16">
      <Empty title={t.notFound.title} body={t.notFound.body}>
        <Button asChild kind="primary">
          <Link to="/">{t.notFound.action}</Link>
        </Button>
      </Empty>
    </main>
  ),
  errorComponent: () => (
    <main className="p-6 md:p-16">
      <Empty title={t.crashed.title} body={t.crashed.body}>
        <Button kind="primary" onClick={() => location.reload()}>
          {t.crashed.action}
        </Button>
      </Empty>
    </main>
  ),
})

type Client = { context: { client: QueryClient } }
/** Nobody lives here yet. When the server does not answer, the screen says so itself. */
const isFresh = async (client: QueryClient) => (await client.fetchQuery(loginOptionsQuery).catch(() => null))?.fresh ?? false

const login = createRoute({
  getParentRoute: () => root,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): { idle?: true } => (search['idle'] === true ? { idle: true } : {}),
  beforeLoad: async ({ context }: Client) => {
    if (await isFresh(context.client)) throw redirect({ to: '/setup' })
  },
  component: LoginScreen,
})
const join = createRoute({ getParentRoute: () => root, path: '/join', component: JoinScreen })
const forgot = createRoute({ getParentRoute: () => root, path: '/forgot', component: ForgotScreen })
const reset = createRoute({ getParentRoute: () => root, path: '/reset', beforeLoad: takeResetToken, component: ResetScreen })
/** Between the password and the app. */
const secondStep = createRoute({
  getParentRoute: () => root,
  path: '/second-step',
  beforeLoad: async () => {
    const { signedIn, next } = await api.get<SessionStateDto>('/auth/session')
    if (!next) throw redirect({ to: signedIn ? '/' : '/login' })
    return { next }
  },
  component: SecondStepScreen,
})

/** Everything behind the login. */
const mustBeSignedIn = async ({ context }: Client) => {
  let me
  try {
    // Asking first keeps "signed out" from showing up as an error in the browser console.
    if (!context.client.getQueryData(meQuery.queryKey) && !(await api.get<{ signedIn: boolean }>('/auth/session')).signedIn) throw new ApiError('signed-out', 401)
    me = await context.client.ensureQueryData(meQuery)
  } catch (error) {
    if (error instanceof ApiError && error.code === 'signed-out') throw redirect({ to: '/login' })
    throw error
  }
  // The setup goes on where it was left.
  if (me.setup) throw redirect({ to: '/setup' })
}
const setup = createRoute({
  getParentRoute: () => root,
  path: '/setup',
  beforeLoad: async ({ context }: Client) => {
    const { signedIn } = await api.get<{ signedIn: boolean }>('/auth/session')
    if (signedIn) {
      if (!(await context.client.ensureQueryData(meQuery)).setup) throw redirect({ to: '/' })
    } else if (!(await isFresh(context.client))) throw redirect({ to: '/login' })
  },
  component: SetupScreen,
})
const signedIn = createRoute({ getParentRoute: () => root, id: 'signed-in', beforeLoad: mustBeSignedIn, component: Outlet })
const app = createRoute({ getParentRoute: () => root, id: 'app', beforeLoad: mustBeSignedIn, component: Shell })

const home = createRoute({
  getParentRoute: () => app,
  path: '/',
  beforeLoad: async ({ context }) => {
    const { latest } = await context.client.ensureQueryData(monthsQuery)
    if (latest) throw redirect({ to: '/month/$month', params: { month: latest }, replace: true })
  },
  component: NoData,
})
const month = createRoute({
  getParentRoute: () => app,
  path: '/month/$month',
  beforeLoad: ({ params }) => {
    if (!isMonth(params.month)) throw redirect({ to: '/' })
  },
  component: OverviewScreen,
})
const year = createRoute({
  getParentRoute: () => app,
  path: '/year/$year',
  // Only years with a finished month have a page. Any other address leads to the latest, without asking for what is not there.
  beforeLoad: async ({ context, params }) => {
    const { years } = await context.client.ensureQueryData(monthsQuery)
    const latest = years.at(-1)
    if (latest && !years.includes(params.year)) throw redirect({ to: '/year/$year', params: { year: latest }, replace: true })
  },
  component: YearScreen,
})
const text = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)
const day = (value: unknown) => (typeof value === 'string' && isPlainDate(value) ? value : undefined)
const size = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= LARGEST_AMOUNT ? value : undefined)
const rows = createRoute({
  getParentRoute: () => app,
  path: '/rows',
  validateSearch: (search: Record<string, unknown>): RowSearch => ({
    month: text(search['month']),
    category: text(search['category']),
    merchant: text(search['merchant']),
    q: search['q'] === undefined ? undefined : String(search['q']) || undefined,
    page: Number(search['page']) || undefined,
    type: search['type'] === 'spending' || search['type'] === 'income' ? search['type'] : undefined,
    from: day(search['from']),
    to: day(search['to']),
    min: size(search['min']),
    max: size(search['max']),
    account: text(search['account']),
    sort: search['sort'] === 'amount' ? 'amount' : undefined,
    tag: text(search['tag']),
  }),
  component: RowsScreen,
})
const trends = createRoute({
  getParentRoute: () => app,
  path: '/trends',
  validateSearch: (search: Record<string, unknown>): { category?: string; months?: number } => {
    const category = text(search['category'])
    return { ...(category ? { category } : {}), ...(search['months'] === 6 || search['months'] === 24 ? { months: search['months'] } : {}) }
  },
  component: TrendsScreen,
})
const tag = createRoute({
  getParentRoute: () => app,
  path: '/tags/$id',
  validateSearch: (search: Record<string, unknown>): { category?: string } => {
    const category = text(search['category'])
    return category ? { category } : {}
  },
  component: TagScreen,
})
const screens = [
  createRoute({ getParentRoute: () => app, path: '/tags', component: TagsScreen }),
  createRoute({ getParentRoute: () => app, path: '/shared-costs', component: SharedCostsScreen }),
  createRoute({ getParentRoute: () => app, path: '/import', component: ImportScreen }),
  createRoute({ getParentRoute: () => app, path: '/review', component: ReviewScreen }),
  createRoute({ getParentRoute: () => app, path: '/savings', component: SavingsScreen }),
  createRoute({ getParentRoute: () => app, path: '/bills', component: BillsScreen }),
  createRoute({ getParentRoute: () => app, path: '/ahead', component: AheadScreen }),
  createRoute({ getParentRoute: () => app, path: '/goals', component: GoalsScreen }),
  createRoute({ getParentRoute: () => app, path: '/what-if', component: WhatIfScreen }),
  createRoute({ getParentRoute: () => app, path: '/household', component: HouseholdScreen }),
  createRoute({ getParentRoute: () => app, path: '/safety', component: SafetyScreen }),
  createRoute({ getParentRoute: () => app, path: '/categories', component: CategoriesScreen }),
  createRoute({ getParentRoute: () => app, path: '/learned', component: LearnedScreen }),
] as const
/** The check-in has no navigation on purpose. */
const checkIn = createRoute({
  getParentRoute: () => signedIn,
  path: '/check-in/$month',
  beforeLoad: ({ params }) => {
    if (!isMonth(params.month)) throw redirect({ to: '/' })
  },
  component: CheckInScreen,
})

const tree = root.addChildren([login, join, forgot, reset, secondStep, setup, app.addChildren([home, month, year, rows, trends, tag, ...screens]), signedIn.addChildren([checkIn])])

export const createAppRouter = (client: QueryClient) =>
  createRouter({ routeTree: tree, context: { client }, scrollRestoration: true, defaultPreload: 'intent', defaultPreloadStaleTime: 0 })
