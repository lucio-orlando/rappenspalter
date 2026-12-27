import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { guessMapping, type ParsedRow } from '@rappen/core'
import { ABOUT_ONESELF, gaps, NO_GAPS } from './routes.js'
import { HEADER, type Person, startWorld, type World } from './world.js'

let world: World
let lea: Person, marco: Person
let marcosAccount: string, leasAccount: string
let categories: Record<string, string>
beforeAll(async () => {
  world = await startWorld({ marcoIsDone: true })
  lea = await world.as('lea@example.com')
  marco = await world.as('marco@example.com')
  const own = async (who: Person) => (await who.get('/accounts')).body.find((a: any) => a.owner === 'me' && a.kind === 'BANK').id
  marcosAccount = await own(marco)
  leasAccount = await own(lea)
  categories = Object.fromEntries((await lea.get('/categories')).body.map((c: any) => [c.key, c.id]))
})
afterAll(() => world.stop())

const row = (date: string, amount: number, text: string): ParsedRow => ({ date, amount, text, bankRef: null, currency: 'CHF' })
const importRows = async (who: Person, accountId: string, rows: ParsedRow[]) => {
  const { toBankCsv } = await import('../src/demo/files.js')
  const content = toBankCsv('x', rows)
  return who.upload('/imports', [['x.csv', content]], [{ accountId, mapping: guessMapping(content.toString('latin1'), 'windows-1252') }])
}

describe('login', () => {
  beforeEach(() => world.forgetTries())
  /** A new one each time, like after a restart. */
  const newLimit = async () => {
    const { LoginRateLimit, tries } = await import('../src/auth/rate-limit.js')
    const limit = new LoginRateLimit(world.prisma)
    return {
      attempt: (email: string, address: string, now: number) => limit.attempt(tries.login(email, null), address, now),
      succeeded: (email: string, address: string) => limit.succeeded(tries.login(email, null), address),
    }
  }

  it('lets no more guesses through when they all come at once', async () => {
    const guess = () => request(world.server).post('/api/auth/login').set(HEADER).send({ email: 'lea@example.com', password: 'wrong' })
    await new Promise<void>((ready) => (world.server.listening ? ready() : world.server.listen(0, '127.0.0.1', () => ready())))
    const statuses = (await Promise.all(Array.from({ length: 25 }, guess))).map((r) => r.status)
    expect(statuses.filter((s) => s === 401)).toHaveLength(5)
    expect(statuses.filter((s) => s === 429)).toHaveLength(20)
  })

  it('forgets old failures, and gives back the place of a correct login', async () => {
    const limit = await newLimit()
    for (let i = 0; i < 40; i++) expect(await limit.attempt(`somebody${i}@example.com`, `address${i}`, 0)).toBe(true)
    expect(await limit.attempt('lea@example.com', 'home', 16 * 60_000)).toBe(true)
    // Hers: from this network, from everywhere, and the network itself.
    expect(await world.prisma.loginTries.count()).toBe(3)
    for (let i = 0; i < 50; i++) {
      expect(await limit.attempt('lea@example.com', 'home', 20 * 60_000)).toBe(true)
      await limit.succeeded('lea@example.com', 'home')
    }
  })

  it('remembers wrong tries after a restart', async () => {
    for (let i = 0; i < 5; i++) expect(await (await newLimit()).attempt('lea@example.com', 'home', 0)).toBe(true)
    expect(await (await newLimit()).attempt('lea@example.com', 'home', 1000)).toBe(false)
  })

  it('slows down instead of locking out: never more than a minute', async () => {
    const limit = await newLimit()
    const attempt = (second: number) => limit.attempt('lea@example.com', 'home', second * 1000)
    for (let i = 0; i < 5; i++) await attempt(0)
    let last = 0
    for (const wait of [15, 30, 60, 60, 60]) {
      // Trying too early does not make it longer.
      for (const early of [1, wait - 1]) expect([wait, early, await attempt(last + early)]).toEqual([wait, early, false])
      last += wait
      expect([wait, await attempt(last)]).toEqual([wait, true])
    }
    await limit.succeeded('lea@example.com', 'home')
    for (let i = 0; i < 5; i++) expect(await attempt(last)).toBe(true)
  })

  it('also slows down one address that tries many emails, and nobody else', async () => {
    const limit = await newLimit()
    for (let i = 0; i < 30; i++) expect(await limit.attempt(`somebody${i}@example.com`, 'home', 0)).toBe(true)
    expect(await limit.attempt('lea@example.com', 'home', 1000)).toBe(false)
    // What was refused does not count as a try.
    expect(await world.prisma.loginTries.count()).toBe(61)
    expect(await limit.attempt('lea@example.com', 'elsewhere', 1000)).toBe(true)
    expect(await limit.attempt('marco@example.com', 'home', 15_000)).toBe(true)
  })

  it('keeps no readable trace of what was typed', async () => {
    await (await newLimit()).attempt('my-password-by-mistake', 'home', 0)
    expect(JSON.stringify(await world.prisma.loginTries.findMany())).not.toMatch(/mistake|home/)
  })
})

it('does not start without a proper secret', async () => {
  const { createApp } = await import('../src/app.js')
  const secret = process.env['SESSION_SECRET']!
  process.env['SESSION_SECRET'] = 'short'
  try {
    await expect(createApp()).rejects.toThrow('SESSION_SECRET')
  } finally {
    process.env['SESSION_SECRET'] = secret
  }
})

describe('a rule made on a private row', () => {
  it('stays with its author: the partner neither sees it nor gets rows sorted by it', async () => {
    await importRows(marco, marcosAccount, [row('2026-12-01', -45000, 'MIGROS M AARAU 4412')])
    const present = (await marco.get('/transactions?q=migros&month=2026-12')).body.rows.find((r: any) => r.amount === -45000)
    await marco.send('post', '/transactions/visibility', { ids: [present.id], visibility: 'HIDDEN' })
    const before = JSON.stringify((await lea.get('/rules')).body)
    const range = { min: 36000, max: 54000 }
    expect((await marco.send('post', '/transactions/category', { ids: [present.id], categoryId: categories['gifts'], scope: 'always', range })).status).toBe(200)

    expect(JSON.stringify((await lea.get('/rules')).body)).toBe(before)
    expect((await marco.get('/rules')).body).toContainEqual(expect.objectContaining({ merchantName: 'Migros', minAmount: 36000, mine: true }))

    await importRows(lea, leasAccount, [row('2026-12-02', -44000, 'MIGROS M AARAU 4412')])
    const hers = (await lea.get('/transactions?q=migros&month=2026-12')).body.rows.find((r: any) => r.amount === -44000)
    expect(hers.splits[0]).toMatchObject({ categoryId: categories['groceries.supermarket'], source: 'SHOP' })
  })
})

describe('a rule made before its row became private', () => {
  it('goes with the row', async () => {
    await importRows(marco, marcosAccount, [row('2026-12-03', -61000, 'COOP AARAU')])
    const present = (await marco.get('/transactions?q=coop&month=2026-12')).body.rows.find((r: any) => r.amount === -61000)
    await marco.send('post', '/transactions/category', { ids: [present.id], categoryId: categories['gifts'], scope: 'always', range: { min: 60000, max: 62000 } })
    const seen = async () => (await lea.get('/rules')).body.some((r: any) => r.minAmount === 60000)
    expect(await seen()).toBe(true)
    await marco.send('post', '/transactions/visibility', { ids: [present.id], visibility: 'TOTAL_ONLY' })
    expect(await seen()).toBe(false)
  })
})

describe('characters a database cannot store', () => {
  it('are not looked for in what nobody reads, however deep it goes', async () => {
    const deep = `{"key":"x","decision":"reset","more":${'['.repeat(300_000)}${']'.repeat(300_000)}}`
    const browser = request.agent(world.app.getHttpServer())
    await browser.post('/api/auth/demo').set(HEADER).send({ email: 'lea@example.com' }).expect(204)
    const { status } = await browser.post('/api/bills/decision').set(HEADER).set('Content-Type', 'application/json').send(deep)
    expect(status).toBeLessThan(500)
  })

  it('are refused in every kind of request', async () => {
    const answers = [
      await lea.get('/transactions?q=%00'),
      await lea.send('post', '/accounts', { name: 'a\u0000b', kind: 'BANK', owner: 'me', iban: null }),
      await lea.send('post', '/simulator/scenarios', { name: 'x', startBalance: 0, changes: [{ type: 'add-monthly', label: 'a\u0000', amount: 1 }] }),
      await lea.send('post', '/auth/login', { email: 'a\u0000', password: 'b' }),
    ]
    expect(answers.map((a) => [a.status, a.body.code])).toEqual(answers.map(() => [400, 'invalid']))
  })

  it('are dropped from files, and the rest of the row is kept', async () => {
    const content = 'Datum;Text;Betrag\n01.12.2026;NULL\u0000ZEICHEN;-5.00\n'
    const result = await lea.upload('/imports', [['nul.csv', content]], [{ accountId: leasAccount, mapping: guessMapping(content, 'utf-8') }])
    expect(result.body).toMatchObject({ committed: true, total: { fresh: 1 } })
  })
})

it('refuses an upload that is too large as a whole', async () => {
  const nine = Buffer.alloc(9 * 1024 * 1024, 'a')
  const result = await lea.upload('/imports/preview', Array.from({ length: 5 }, (_, i) => [`${i}.csv`, nine] as [string, Buffer]))
  expect([result.status, (result.body as any).code]).toEqual([413, 'file-too-large'])
})

describe('somebody from another household', () => {
  /** What everything in the database looks like. Logins are left out, because they note every visit. */
  const fingerprints = async () => {
    const tables = await world.prisma.$queryRaw<{ name: string }[]>`select tablename as name from pg_tables where schemaname = 'public' and tablename not in ('Session', 'LoginEvent', 'LoginTries', '_prisma_migrations') order by 1`
    const result: Record<string, string | null> = {}
    for (const { name } of tables) result[name] = (await world.prisma.$queryRawUnsafe<{ print: string | null }[]>(`select md5(string_agg(t::text, '|' order by t::text)) as print from "${name}" t`))[0]!.print
    return result
  }

  it('finds nothing: every id is unknown and every list is empty', async () => {
    const { prisma } = world
    const others = { householdId: world.seeded.householdId }
    const id = async (table: 'transaction' | 'importBatch' | 'contract' | 'experiment' | 'scenario' | 'rule' | 'checkIn' | 'account') =>
      ((await (prisma[table] as any).findFirst({ where: others, select: { id: true } })) as { id: string }).id
    await lea.send('post', '/simulator/scenarios', { name: 'x', startBalance: 0, changes: [] })
    await lea.send('post', '/bills/contracts', { name: 'x', endDate: '2027-05-31', noticeValue: 1, noticeUnit: 'months', seriesKey: null })
    const scenario = { name: 'x', startBalance: 0, changes: [] }
    const contract = { name: 'x', endDate: '2027-01-31', noticeValue: 1, noticeUnit: 'months', seriesKey: null }
    const rowId = await id('transaction')
    const tagId = (await lea.get('/tags')).body[0].id as string
    const goal = { name: 'x', amount: 1000, saved: 0, month: '2027-05' }
    await lea.send('post', '/goals', goal)
    const goalId = (await lea.get('/goals')).body[0].id as string
    const settledId = ((await lea.send('post', '/shared-costs/settled', { amount: 100, byMe: true, date: '2026-12-01' })).body as { id: string }).id
    const sessionId = (await prisma.session.findFirstOrThrow({ where: { user: others } })).id
    const before = await fingerprints()

    const other = await prisma.household.create({ data: { name: 'Others' } })
    await prisma.user.create({ data: { householdId: other.id, name: 'Nina', email: 'nina@example.com', passwordHash: 'x' } })
    const nina = await world.as('nina@example.com')
    const ninasTag = ((await nina.send('post', '/tags', { name: 'x' })).body as { id: string }).id
    const attempts: ['get' | 'post' | 'put' | 'delete', string, object?][] = [
      ['get', `/transactions/${rowId}`],
      ['get', `/transactions/${rowId}/affected?categoryId=${categories['gifts']}`],
      ['put', `/transactions/${rowId}/splits`, [{ amount: -1, categoryId: categories['gifts'] }]],
      ['post', `/transactions/${rowId}/peer`, { peerId: rowId }],
      ['post', '/transactions/category', { ids: [rowId], categoryId: categories['gifts'], scope: 'one' }],
      ['post', '/transactions/visibility', { ids: [rowId], visibility: 'HIDDEN' }],
      ['post', '/transactions/transfer', { ids: [rowId] }],
      ['post', '/transactions/not-transfer', { ids: [rowId] }],
      ['delete', `/imports/${await id('importBatch')}`],
      ['put', `/bills/contracts/${await id('contract')}`, contract],
      ['post', `/bills/contracts/${await id('contract')}/cancelled`, { cancelled: true }],
      ['delete', `/bills/contracts/${await id('contract')}`],
      ['post', `/savings/experiments/${await id('experiment')}/stop`],
      ['post', `/savings/experiments/${await id('experiment')}/exclude`, { month: '2026-11', excluded: true }],
      ['post', '/savings/experiments', { title: 'x', categoryId: categories['gifts'], watchedCategoryIds: [], suggestionKey: null }],
      ['put', `/simulator/scenarios/${await id('scenario')}`, scenario],
      ['delete', `/simulator/scenarios/${await id('scenario')}`],
      ['delete', `/rules/${await id('rule')}`],
      ['put', `/rules/${await id('rule')}`, { categoryId: categories['gifts'] }],
      ['put', `/categories/${categories['gifts']}`, { name: 'x' }],
      ['put', `/categories/${categories['gifts']}/hidden`, { hidden: true }],
      ['put', '/categories/limits', [{ id: categories['gifts'], amount: 100 }]],
      ['post', '/categories', { name: 'x', parentId: categories['gifts'] }],
      ['post', '/check-ins/2026-11/ratings', { transactionId: rowId, score: 1 }],
      ['get', '/overview/2026-11'],
      ['get', '/years/2026'],
      ['put', `/tags/${tagId}`, { name: 'x' }],
      ['delete', `/tags/${tagId}`],
      ['get', `/tags/${tagId}/candidates?from=2026-01-01&to=2026-12-31`],
      ['post', `/tags/${tagId}/rows`, { add: [], remove: [rowId] }],
      ['post', `/tags/${ninasTag}/rows`, { add: [rowId], remove: [] }],
      ['post', `/tags/${ninasTag}/rows`, { add: [], remove: [rowId] }],
      ['put', `/goals/${goalId}`, goal],
      ['delete', `/goals/${goalId}`],
      ['post', '/transactions/undo', { kind: 'moves', moves: [{ from: null, source: 'NONE', to: categories['gifts'], ids: [rowId] }] }],
      ['post', '/transactions/paid-for', { ids: [rowId], paidFor: 'partner' }],
      ['put', '/shared-costs/rule', { way: 'half', from: '2026-01-01', eachOwn: [categories['gifts']] }],
      ['post', '/shared-costs/rule/undo', { way: 'half', from: '2026-01-01', eachOwn: [categories['gifts']] }],
      ['delete', `/shared-costs/settled/${settledId}`],
      ['put', '/shared-costs/each-own', { ids: [categories['gifts']] }],
      ['post', `/transactions/${rowId}/double`, { answer: 'fine' }],
      ['delete', `/accounts/${await id('account')}`],
      ['delete', `/auth/sessions/${sessionId}`],
      ['delete', '/setup/invite'],
    ]
    for (const [method, path, body] of attempts) {
      const answer = method === 'get' ? await nina.get(path) : await nina.send(method, path, body)
      expect([method, path, answer.status]).toEqual([method, path, 404])
    }
    for (const path of ['/imports', '/imports/preview']) {
      const content = 'Datum;Text;Betrag\n01.12.2026;FREMD;-5.00\n'
      const answer = await nina.upload(path, [['x.csv', content]], [{ accountId: await id('account'), mapping: guessMapping(content, 'utf-8') }])
      expect([path, answer.status]).toEqual([path, 404])
    }

    // Her own tag is all she has.
    expect((await nina.get('/tags')).body).toEqual([expect.objectContaining({ id: ninasTag, count: 0 })])
    expect((await nina.get(`/transactions?tag=${tagId}`)).body).toMatchObject({ rows: [], count: 0 })
    await nina.send('delete', `/tags/${ninasTag}`)
    expect((await nina.get('/shared-costs')).body).toMatchObject({ rule: null, balance: 0, months: [], settled: [], eachOwn: [] })
    for (const path of ['/goals', '/transactions', '/accounts', '/rules', '/imports', '/months', '/review', '/bills', '/savings', '/simulator', '/categories', '/transactions?type=spending', '/transactions?account=partner']) {
      const text = JSON.stringify((await nina.get(path)).body)
      expect(text.includes('merchantName') || text.includes('"name"'), path).toBe(false)
    }
    // These take no id. They make something of her own, whatever is in them, and nothing of the others changes.
    const own: Record<string, [reason: string, body: object, path?: string]> = {
      'post /accounts': ['a new account of her own', { name: 'x', kind: 'BANK', owner: 'me', iban: null }],
      'post /bills/contracts': ['a new contract of her own', contract],
      'post /bills/decision': ['a key, kept with her own household', { key: 'x', decision: 'reset' }],
      'post /bills/worth': ['a key, kept with her own household', { key: 'x', score: 1 }],
      'post /savings/decline': ['a key, kept with her own household', { key: 'x' }],
      'post /goals': ['a new goal of her own', goal],
      'post /simulator/scenarios': ['a new experiment of her own', scenario],
      'post /tags': ['a new tag of her own', { name: 'y' }],
      'post /shared-costs/settled': ['a new payment of her own', { amount: 5, byMe: true, date: '2026-12-01' }],
      'delete /shared-costs/rule': ['the rule of her own household', {}],
      'put /forecast': ['the plan of her own household', {}],
      'post /transactions/sort-again': ['her own rows', {}],
      'post /setup/invite': ['the free place in her own household', {}],
      'post /check-ins/:month/step': ['her own check-in', { step: 'rate' }, '/check-ins/2026-11/step'],
      'post /check-ins/:month/finish-rating': ['her own check-in', {}, '/check-ins/2026-11/finish-rating'],
      'post /check-ins/:month/goal': ['her own check-in', { goal: 'x' }, '/check-ins/2026-11/goal'],
    }
    for (const [route, [, body, path]] of Object.entries(own)) {
      const [method, pattern] = route.split(' ') as ['post' | 'put' | 'delete', string]
      expect([route, (await nina.send(method, path ?? pattern, body)).status < 500]).toEqual([route, true])
    }
    const reasons = { ...ABOUT_ONESELF, ...Object.fromEntries(Object.entries(own).map(([route, [reason]]) => [route, reason])) }
    const covered = gaps(world, [...attempts, ['post', '/imports'], ['post', '/imports/preview']], reasons)
    expect(covered.count).toBeGreaterThan(60)
    expect(covered).toMatchObject(NO_GAPS)

    await prisma.household.delete({ where: { id: other.id } }).catch(async () => { await prisma.user.deleteMany({ where: { householdId: other.id } }); await prisma.household.delete({ where: { id: other.id } }) })
    expect(await fingerprints()).toEqual(before)
  })
})
