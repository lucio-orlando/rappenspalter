import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type CategoryDto, guessMapping, isSpending, lastDay } from '@rappen/core'
import { ABOUT_ONESELF, gaps, NO_GAPS } from './routes.js'
import { type Person, startWorld, type World } from './world.js'

/**
 * Marco must not learn anything about Lea's private rows, and the other way round.
 * Two kinds of proof: nothing recognisable appears in any response, and every response
 * stays the same, byte for byte, when the private rows are removed.
 */
let world: World
let lea: Person, marco: Person
beforeAll(async () => {
  world = await startWorld({ marcoIsDone: true })
  lea = await world.as('lea@example.com')
  marco = await world.as('marco@example.com')
  // Both put their private spending on the shared tag, so that its numbers have something to give away. A second tag stays empty.
  const [tag] = (await lea.get('/tags')).body
  for (const [name, who] of [['lea', lea], ['marco', marco]] as const) {
    const spent = (await privateRows(name)).filter((r) => r.amount < 0).map((r) => r.id)
    expect((await who.send('post', `/tags/${tag.id}/rows`, { add: spent, remove: [] })).status).toBe(204)
  }
  await lea.send('post', '/tags', { name: 'Still empty' })
  // And their private rows say who they were for, so that what is between the two has something to give away as well.
  await world.prisma.transaction.updateMany({ where: { visibility: { not: 'SHARED' } }, data: { paidFor: 'PARTNER' } })
  // They are from before the app knew these shops, so that the number of rows to sort again would tell of them.
  const known = { rawText: { contains: 'COOP' }, visibility: 'SHARED' } as const
  await world.prisma.split.updateMany({ where: { source: 'SHOP', transaction: { OR: [known, { visibility: { not: 'SHARED' } }] } }, data: { categoryId: null, source: 'NONE' } })
})
afterAll(() => world.stop())

const SECRETS = {
  lea: ['UHREN', 'Uhren', 'COIFFEUR', 'Coiffeur'],
  marco: ['GOLDSCHMIED', 'Goldschmied', 'STEAM', 'Steam'],
}

const privateRows = (owner: 'lea' | 'marco') =>
  world.prisma.transaction.findMany({
    where: { visibility: { not: 'SHARED' }, account: { ownerId: world.seeded[owner].userId } },
    select: { id: true, amount: true, visibility: true, date: true, merchantId: true, importBatchId: true },
  })

async function urls(viewer: Person): Promise<string[]> {
  const months = (await viewer.get('/months')).body.months.map((m: { month: string }) => m.month) as string[]
  const row = (await viewer.get('/transactions')).body.rows[0].id
  const all = (await viewer.get('/categories')).body as CategoryDto[]
  const categories = all.map((c) => c.id)
  const tags = (await viewer.get('/tags')).body.map((t: { id: string }) => t.id) as string[]
  expect(tags).toHaveLength(2)
  const concrete: Record<string, string[]> = {
    '/tags': ['/tags'],
    '/tags/:id/candidates': tags.flatMap((t) => [`/tags/${t}/candidates?from=2025-01-01&to=2026-12-31`, ...months.map((m) => `/tags/${t}/candidates?from=${m}-01&to=${lastDay(m)}`)]),
    '/health': ['/health'],
    '/auth/options': ['/auth/options'],
    '/auth/me': ['/auth/me'],
    '/auth/session': ['/auth/session'],
    '/auth/safety': ['/auth/safety'],
    '/categories': ['/categories'],
    '/months': ['/months'],
    '/accounts': ['/accounts'],
    '/rules': ['/rules'],
    '/imports': ['/imports'],
    '/review': ['/review'],
    '/bills': ['/bills'],
    '/savings': ['/savings'],
    '/simulator': ['/simulator'],
    '/forecast': ['/forecast'],
    '/goals': ['/goals'],
    '/shared-costs': ['/shared-costs'],
    '/overview/:month': months.map((m) => `/overview/${m}`),
    '/check-ins/:month': months.map((m) => `/check-ins/${m}`),
    '/years/:year': ['/years/2025', '/years/2026'],
    '/trends': ['/trends', '/trends?months=36'],
    '/trends/:id': all.filter(isSpending).map((c) => `/trends/${c.id}?months=36`),
    '/transactions': [
      ...Array.from({ length: 16 }, (_, page) => `/transactions?page=${page}`),
      ...months.map((m) => `/transactions?month=${m}`),
      '/transactions?month=2026',
      ...categories.map((c) => `/transactions?category=${c}`),
      '/transactions?category=none',
      '/transactions?type=spending', '/transactions?type=income', '/transactions?account=partner', '/transactions?sort=amount', '/transactions?min=1',
      ...months.map((m) => `/transactions?type=spending&month=${m}`),
      ...['uhren', 'goldschmied', 'steam', 'coiffeur', 'huber'].map((q) => `/transactions?q=${q}`),
      ...tags.flatMap((t) => [`/transactions?tag=${t}`, `/transactions?tag=${t}&type=spending`]),
    ],
    '/transactions/export': ['/transactions/export', ...months.map((m) => `/transactions/export?month=${m}`), '/transactions/export?month=2026', '/transactions/export?q=steam', ...tags.map((t) => `/transactions/export?tag=${t}`)],
    '/transactions/sort-again': ['/transactions/sort-again'],
    '/transactions/:id': [`/transactions/${row}`],
    '/transactions/:id/affected': categories.slice(0, 3).map((c) => `/transactions/${row}/affected?categoryId=${c}`),
  }
  const existing = world.routes().filter((r) => r.method === 'get').map((r) => r.path)
  expect(existing.length).toBeGreaterThan(15)
  expect(existing.filter((path) => !concrete[path])).toEqual([])
  return Object.values(concrete).flat()
}

const snapshot = async (viewer: Person, list: string[]) => {
  const result: Record<string, string> = {}
  for (const url of list) {
    const response = await viewer.raw(url)
    expect([url, response.status]).toEqual([url, 200])
    // The time of the viewer's own last request, written down once a minute. Nothing else may differ.
    result[url] = url === '/auth/safety' ? response.text.replace(/"seenAt":"[^"]+"/g, '"seenAt":"now"') : response.text
  }
  return result
}

const pairs = [
  { viewer: 'lea', partner: 'marco' },
  { viewer: 'marco', partner: 'lea' },
] as const
const person = (name: 'lea' | 'marco') => (name === 'lea' ? lea : marco)

describe.each(pairs)('$viewer looking at $partner', ({ viewer, partner }) => {
  it('sees no id, shop, or import of a private row on any endpoint', async () => {
    const rows = await privateRows(partner)
    expect(rows.length).toBeGreaterThan(3)
    const responses = await snapshot(person(viewer), await urls(person(viewer)))
    for (const [url, body] of Object.entries(responses)) {
      for (const secret of [...SECRETS[partner], ...rows.flatMap((r) => [r.id, r.importBatchId!])]) {
        expect(body.includes(secret), `${url} contains ${secret}`).toBe(false)
      }
    }
  })

  it('gets 404, never 403, for everything that takes a row or something else of the partner', async () => {
    const [row] = await privateRows(partner)
    const own = (await person(viewer).get('/transactions')).body.rows.find((r: { type: string }) => r.type === 'normal')
    const categoryId = own.splits[0].categoryId ?? (await person(viewer).get('/categories')).body[0].id
    const id = row!.id
    const split = { amount: row!.amount, categoryId }
    const theirs = { userId: world.seeded[partner].userId }
    const ruleId = (await world.prisma.rule.create({ data: { ...theirs, householdId: world.seeded.householdId, merchantId: row!.merchantId!, categoryId, isPrivate: true } })).id
    const batchId = (await world.prisma.importBatch.findFirstOrThrow({ where: { ...theirs, undoneAt: null } })).id
    const accountId = (await world.prisma.account.findFirstOrThrow({ where: { ownerId: theirs.userId } })).id
    const sessionId = (await world.prisma.session.findFirstOrThrow({ where: theirs })).id
    const tagId = (await person(viewer).get('/tags')).body[0].id
    const attempts: [string, 'get' | 'post' | 'put' | 'delete', string, object?][] = [
      ['one', 'get', `/transactions/${id}`],
      ['affected', 'get', `/transactions/${id}/affected?categoryId=${categoryId}`],
      ['splits', 'put', `/transactions/${id}/splits`, [split]],
      ['peer', 'post', `/transactions/${id}/peer`, { peerId: own.id }],
      ['peer body', 'post', `/transactions/${own.id}/peer`, { peerId: id }],
      ['category', 'post', '/transactions/category', { ids: [id], categoryId, scope: 'one' }],
      ['category mixed', 'post', '/transactions/category', { ids: [own.id, id], categoryId, scope: 'always' }],
      ['visibility', 'post', '/transactions/visibility', { ids: [id], visibility: 'SHARED' }],
      ['transfer', 'post', '/transactions/transfer', { ids: [id] }],
      ['not transfer', 'post', '/transactions/not-transfer', { ids: [id] }],
      ['undo', 'post', '/transactions/undo', { kind: 'rows', ruleId: null, rows: [{ id, visibility: 'SHARED', splits: [{ ...split, source: 'MANUAL' }], after: 'SHARED' }] }],
      ['undo sorting', 'post', '/transactions/undo', { kind: 'moves', moves: [{ from: null, source: 'NONE', to: categoryId, ids: [id] }] }],
      ['paid for', 'post', '/transactions/paid-for', { ids: [id], paidFor: 'partner' }],
      ['paid for mixed', 'post', '/transactions/paid-for', { ids: [own.id, id], paidFor: null }],
      ['rating', 'post', '/check-ins/2026-11/ratings', { transactionId: id, score: 1 }],
      ['double', 'post', `/transactions/${id}/double`, { answer: 'fine' }],
      ['tag', 'post', `/tags/${tagId}/rows`, { add: [id], remove: [] }],
      ['tag mixed', 'post', `/tags/${tagId}/rows`, { add: [own.id], remove: [id] }],
      ['private rule', 'put', `/rules/${ruleId}`, { categoryId }],
      ['private rule gone', 'delete', `/rules/${ruleId}`],
      ['import', 'delete', `/imports/${batchId}`],
      ['account', 'delete', `/accounts/${accountId}`],
      ['login', 'delete', `/auth/sessions/${sessionId}`],
    ]
    const ids = [id, ruleId, batchId, accountId, sessionId]
    const missing = '3b241101-e2bb-4255-8caf-4136c566a962'
    for (const [name, method, path, body] of attempts) {
      const call = (p: string, b?: object) => (method === 'get' ? person(viewer).get(p) : person(viewer).send(method, p, b))
      const real = await call(path, body)
      expect([name, real.status, real.body]).toEqual([name, 404, { code: 'not-found' }])
      // Exactly what a row that never existed gives.
      const swap = (value: string) => ids.reduce((text, one) => text.replaceAll(one, missing), value)
      const fake = await call(swap(path), body && JSON.parse(swap(JSON.stringify(body))))
      expect([name, fake.status, fake.body]).toEqual([name, real.status, real.body])
    }
    // A file for an account of the partner gets the same answer as one for an account that never existed.
    const content = 'Datum;Text;Betrag\n01.12.2026;FREMD;-5.00\n'
    for (const path of ['/imports', '/imports/preview']) {
      const answers = []
      for (const into of [accountId, missing]) answers.push(await person(viewer).upload(path, [['x.csv', content]], [{ accountId: into, mapping: guessMapping(content, 'utf-8') }]))
      expect([path, ...answers.map((a) => [a.status, a.body])]).toEqual([path, [404, { code: 'not-found' }], [404, { code: 'not-found' }]])
    }
    expect((await privateRows(partner)).map((r) => r.id)).toContain(id)
    expect(await world.prisma.rule.count({ where: { id: ruleId } })).toBe(1)
    await world.prisma.rule.delete({ where: { id: ruleId } })

    const both = 'belongs to both, and takes neither a row nor anything else of one person'
    const covered = gaps(world, [...attempts.map(([, method, path]) => [method, path] as const), ['post', '/imports'], ['post', '/imports/preview']], {
      ...ABOUT_ONESELF,
      ...Object.fromEntries(['post /bills/contracts', 'put /bills/contracts/:id', 'post /bills/contracts/:id/cancelled', 'delete /bills/contracts/:id', 'post /bills/decision', 'post /bills/worth',
        'post /goals', 'put /goals/:id', 'delete /goals/:id', 'post /categories', 'put /categories/limits', 'put /categories/:id', 'put /categories/:id/hidden',
        'post /savings/experiments', 'post /savings/experiments/:id/stop', 'post /savings/experiments/:id/exclude', 'post /savings/decline',
        'post /simulator/scenarios', 'put /simulator/scenarios/:id', 'delete /simulator/scenarios/:id', 'post /tags', 'put /tags/:id', 'delete /tags/:id', 'put /forecast',
        'put /shared-costs/rule', 'put /shared-costs/each-own', 'delete /shared-costs/rule', 'post /shared-costs/rule/undo', 'post /shared-costs/settled', 'delete /shared-costs/settled/:id'].map((route) => [route, both])),
      'post /accounts': 'a new account of the caller',
      'post /transactions/sort-again': 'changes only rows the caller may see: test above, "to sort again"',
      'post /check-ins/:month/step': 'the check-in of the caller',
      'post /check-ins/:month/finish-rating': 'the check-in of the caller',
      'post /check-ins/:month/goal': 'a goal for both, without a row',
      'post /setup/invite': 'needs a free place, so there is no partner yet',
      'delete /setup/invite': 'needs a free place, so there is no partner yet',
    })
    expect(covered).toMatchObject(NO_GAPS)
  })

  it('cannot make a shared row of the partner private', async () => {
    const theirs = await world.prisma.transaction.findFirstOrThrow({
      where: { visibility: 'SHARED', kind: 'NORMAL', account: { ownerId: world.seeded[partner].userId } },
    })
    expect((await person(viewer).get(`/transactions/${theirs.id}`)).body).toMatchObject({ canHide: false })
    expect((await person(viewer).send('post', '/transactions/visibility', { ids: [theirs.id], visibility: 'HIDDEN' })).status).toBe(404)
  })
})

it('keeps every total-only amount secret until the month is closed', async () => {
  const november = (await lea.get('/overview/2026-11')).body
  expect(november).toMatchObject({ closed: false, private: { mine: 9500, partner: null }, totals: { private: 0 } })
  const october = (await lea.get('/overview/2026-10')).body
  expect(october).toMatchObject({ closed: true, private: { mine: 0, partner: 1490 }, totals: { private: 1490 } })
  expect((await marco.get('/overview/2026-10')).body).toMatchObject({ private: { mine: 1490, partner: 0 } })
})

it('shows both people the same household numbers in every month', async () => {
  for (const { month } of (await lea.get('/months')).body.months) {
    const [a, b] = [(await lea.get(`/overview/${month}`)).body, (await marco.get(`/overview/${month}`)).body]
    expect({ ...a, action: 0, private: 0 }).toEqual({ ...b, action: 0, private: 0 })
  }
})

it('does not show the partner a card bill that would give away a hidden purchase', async () => {
  const bills = await world.prisma.transaction.findMany({ where: { kind: 'CARD_BILL' }, select: { id: true } })
  expect(bills.length).toBeGreaterThan(10)
  expect((await lea.get(`/transactions/${bills[0]!.id}`)).status).toBe(200)
  expect((await marco.get(`/transactions/${bills[0]!.id}`)).status).toBe(404)
})

it('counts a private row to sort again only for the one it belongs to', async () => {
  const count = async (who: Person) => (await who.get('/transactions/sort-again')).body.rows as number
  const [hers, his] = [await count(lea), await count(marco)]
  expect(hers).toBeGreaterThan(0)
  // What Lea taught sorts her own private rows, so only his are open.
  const own = { source: 'NONE', transaction: { rawText: { contains: 'STEAM' }, visibility: 'TOTAL_ONLY' } } as const
  const { count: open } = await world.prisma.split.updateMany({ where: own, data: { source: 'MANUAL' } })
  expect(open).toBeGreaterThan(0)
  expect([await count(lea), await count(marco)]).toEqual([hers, his - open])
  await world.prisma.split.updateMany({ where: { ...own, source: 'MANUAL' }, data: { source: 'NONE' } })
})

it('hides a shared bill series once its rows become private', async () => {
  const rows = (await marco.get('/transactions?q=kraftwerk')).body.rows.map((r: { id: string }) => r.id)
  const names = async () => (await lea.get('/bills')).body.series.map((s: { merchantName: string }) => s.merchantName)
  expect(await names()).toContain('Kraftwerk Gym')
  const { body } = await marco.send('post', '/transactions/visibility', { ids: rows, visibility: 'HIDDEN' })
  expect(await names()).not.toContain('Kraftwerk Gym')
  await marco.send('post', '/transactions/undo', body.undo)
  expect(await names()).toContain('Kraftwerk Gym')
})

it('shows both the same between them, from two sides', async () => {
  const [a, b] = [(await lea.get('/shared-costs')).body, (await marco.get('/shared-costs')).body]
  // The demo has something to show: a balance, a settlement, and a row that was only for the other.
  expect(a.balance).not.toBe(0)
  expect(a.settled).toHaveLength(1)
  expect((await lea.get('/transactions?q=zalando')).body.rows.filter((r: { paidFor: string }) => r.paidFor === 'partner')).toHaveLength(1)
  expect(b).toMatchObject({ balance: -a.balance, since: a.since })
  expect(b.months).toEqual(a.months.map((m: { month: string; me: number; partner: number; joint: number }) => ({ ...m, me: m.partner, partner: m.me })))
})

// Last, because it removes rows for good.
describe.each(pairs)('without the private rows of $partner', ({ viewer, partner }) => {
  it(`$viewer gets exactly the same answers`, async () => {
    const list = await urls(person(viewer))
    // Total-only rows of closed months are published as one number, so only hidden and still-open ones must leave no trace.
    const before = await snapshot(person(viewer), list)
    const removed = await world.prisma.transaction.deleteMany({
      where: {
        account: { ownerId: world.seeded[partner].userId },
        OR: [{ visibility: 'HIDDEN' }, { visibility: 'TOTAL_ONLY', date: { gte: '2026-11-01' } }],
      },
    })
    expect(removed.count).toBeGreaterThan(1)
    expect(await snapshot(person(viewer), list)).toEqual(before)
  })
})
