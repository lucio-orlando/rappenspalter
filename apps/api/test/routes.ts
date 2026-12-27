import type { World } from './world.js'

type Try = readonly [method: string, path: string, ...rest: unknown[]]

/** The route that answers a path: the exact one before one with a placeholder, as in the router. */
function routeOf(routes: { method: string; path: string }[], method: string, path: string): string | undefined {
  const plain = path.split('?')[0]!
  const fits = routes.filter((r) => r.method === method && new RegExp(`^${r.path.replace(/:\w+/g, '[^/]+')}$`).test(plain))
  return (fits.find((r) => r.path === plain) ?? fits[0])?.path
}

/**
 * Every route that changes something needs a try, or a written reason why it needs none.
 * Read from the router, so whoever adds a route hears of it here. Also finds reasons that are out of date.
 */
export function gaps(world: World, tries: readonly Try[], reasons: Record<string, string>) {
  const writing = world.routes().filter((r) => !['get', 'head'].includes(r.method))
  const tried = new Set(tries.flatMap(([method, path]) => { const route = routeOf(writing, method, path); return route ? [`${method} ${route}`] : [] }))
  const all = writing.map((r) => `${r.method} ${r.path}`)
  return {
    withoutCaseOrReason: all.filter((route) => !tried.has(route) && !reasons[route]?.trim()),
    needlessReasons: Object.keys(reasons).filter((route) => tried.has(route) || !all.includes(route)),
    count: all.length,
  }
}
export const NO_GAPS = { withoutCaseOrReason: [], needlessReasons: [] }

/** Everybody can call these, or they act on the login of whoever calls and take no id of anybody else. */
export const ABOUT_ONESELF: Record<string, string> = {
  'post /auth/login': 'open to everybody: the password decides',
  'post /auth/forgot': 'open to everybody: the same answer for every email',
  'post /auth/reset': 'open to everybody: the link decides',
  'post /auth/demo': 'invented people only, and never on a server',
  'post /auth/leave': 'ends the session of the caller',
  'post /auth/logout': 'ends the sessions of the caller',
  'post /auth/active': 'the session of the caller',
  'post /auth/code': 'the other half of the login of the caller',
  'post /auth/second-step/start': 'the phone of the caller',
  'post /auth/second-step/confirm': 'the phone of the caller',
  'post /auth/second-step/codes': 'the recovery codes of the caller',
  'post /auth/second-step/off': 'the phone of the caller',
  'put /auth/password': 'the password of the caller',
  'put /auth/language': 'the language of the caller',
  'put /setup/step': 'the setup of the caller',
  'post /setup': 'only while nobody lives here',
  'post /setup/join': 'open to everybody: the code decides',
}
