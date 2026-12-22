import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { CheckInDto } from '@rappen/core'
import { type Person, startWorld, type World } from './world.js'

let world: World
let lea: Person, marco: Person
beforeAll(async () => {
  world = await startWorld({ marcoIsDone: false })
  lea = await world.as('lea@example.com')
  marco = await world.as('marco@example.com')
})
afterAll(() => world.stop())
const categoryId = async (key: string) => (await lea.get('/categories')).body.find((c: { key: string }) => c.key === key).id

describe('demo household', () => {
  it('has the stories the demo promises', async () => {
    const { body: savings } = await lea.get('/savings')
    expect(savings.experiments.map((e: { result: { outcome: string } }) => e.result.outcome)).toEqual(['running', 'proven', 'not-proven'])
    expect(savings.measured).toBe(savings.experiments[1].result.net)
    const { body: bills } = await lea.get('/bills')
    expect(bills.series.find((s: { merchantName: string }) => s.merchantName === 'Netflix').priceIncrease).toMatchObject({ from: 1890, to: 2090, yearly: 2400 })
    expect(bills.reserve.monthly).toBeGreaterThan(0)
    expect(bills.reserve.startBalance).toBeGreaterThan(0)
    expect(bills.contracts.map((c: { state: { state: string } }) => c.state.state)).toEqual(['open', 'open', 'ended'])
    const review = async (who: Person) => (await who.get('/review')).body.groups.reduce((n: number, g: { rows: unknown[] }) => n + g.rows.length, 0)
    expect(await review(lea)).toBe(15)
    expect(await review(marco)).toBe(15)
    const { body: overview } = await lea.get('/overview/2026-11')
    expect(overview.totals.kept).toBeGreaterThan(0)
    expect(overview.changes.length).toBeGreaterThan(1)
  })
  it('can be imported again without adding a row', async () => {
    const { writeSamples } = await import('../src/demo/seed.js')
    const { mkdtemp, readFile, rm } = await import('node:fs/promises')
    const { tmpdir } = await import('node:os')
    const directory = await mkdtemp(`${tmpdir()}/rappen-`)
    await writeSamples(directory, '2026-12-10')
    const read = async (name: string) => [name, await readFile(`${directory}/${name}`)] as [string, Buffer]
    const files = [await read('household-account.camt053.xml'), await read('household-account-overlap.camt053.xml'), await read('lea-account.csv'), await read('lea-visa.csv')]
    const { body } = await lea.upload('/imports/preview', files)
    await rm(directory, { recursive: true })
    expect(body.files.map((f) => f.status)).toEqual(['ready', 'ready', 'ready', 'ready'])
    expect(body.files[0]).toMatchObject({ counts: { skipped: 1 } })
    expect(body.files[1]).toMatchObject({ counts: { fresh: 0 } })
    const days = await world.prisma.transaction.aggregate({ _max: { date: true } })
    expect(days._max.date! <= '2026-11-30').toBe(true)
    expect(body.total.known).toBeGreaterThan(20)
    expect(body.total.fresh).toBeGreaterThan(10)
  })
})

describe('experiments', () => {
  it('allows one running experiment per category', async () => {
    const input = { title: 'x', categoryId: await categoryId('shopping'), watchedCategoryIds: [], suggestionKey: null }
    expect((await lea.send('post', '/savings/experiments', input)).body).toEqual({ code: 'already-running' })
    expect((await lea.send('post', '/savings/experiments', { ...input, categoryId: await categoryId('leisure') })).status).toBe(204)
    const running = (await marco.get('/savings')).body.experiments[0]
    expect(running).toMatchObject({ startMonth: '2026-12', result: { outcome: 'running', monthsDone: 0 } })
    expect((await lea.send('post', `/savings/experiments/${running.id}/stop`)).status).toBe(204)
  })
  it('keeps a declined suggestion away', async () => {
    const [first] = (await lea.get('/savings')).body.suggestions
    await lea.send('post', '/savings/decline', { key: first.key })
    const keys = (await marco.get('/savings')).body.suggestions.map((s: { key: string }) => s.key)
    expect(keys).not.toContain(first.key)
    expect(keys.length).toBeGreaterThan(0)
  })
})

describe('check-in', () => {
  const path = '/check-ins/2026-11'
  const step = (who: Person, name: string) => who.send('post', `${path}/step`, { step: name })
  const rateAll = async (who: Person, score: number) => {
    const { body } = (await step(who, 'rate')) as { body: CheckInDto }
    for (const { row } of body.purchases) expect((await who.send('post', `${path}/ratings`, { transactionId: row.id, score })).status).toBe(204)
    return body.purchases.map((p) => p.row.id)
  }

  it('keeps answers hidden until both are done, then closes the month', async () => {
    expect((await lea.get(path)).body).toMatchObject({ step: 'import', partner: 'not-started', results: null })
    expect((await step(lea, 'results')).status).toBe(409)
    const ids = await rateAll(lea, 0)
    expect(ids).toHaveLength(10)

    // While Lea is still rating, and after she is done, Marco learns nothing but that.
    const early = JSON.stringify((await marco.get(path)).body)
    expect(early).not.toMatch(/"(partner|mine)":[012]/)
    const waiting = (await lea.send('post', `${path}/finish-rating`)).body as CheckInDto
    expect(waiting).toMatchObject({ iAmDone: true, results: null, goal: null, step: 'rate' })
    const { body: marcoSees } = (await step(marco, 'rate')) as { body: CheckInDto }
    expect(marcoSees).toMatchObject({ partner: 'rated', results: null })
    expect(marcoSees.purchases.map((p) => p.row.id)).toEqual(ids)
    expect(marcoSees.purchases.every((p) => p.score === null)).toBe(true)
    expect((await marco.get('/overview/2026-11')).body.closed).toBe(false)
    expect((await marco.send('post', `${path}/finish-rating`)).status).toBe(409)

    await rateAll(marco, 2)
    const done = (await marco.send('post', `${path}/finish-rating`)).body as CheckInDto
    expect(done.step).toBe('results')
    expect(done.results!.purchases[0]).toMatchObject({ mine: 2, partner: 0 })
    expect((await lea.get(path)).body.results.purchases[0]).toMatchObject({ mine: 0, partner: 2 })
    expect((await lea.get('/overview/2026-11')).body).toMatchObject({ closed: true, private: { partner: 2490 } })
    // Answers are final once they can be compared.
    expect((await marco.send('post', `${path}/ratings`, { transactionId: ids[0], score: 0 })).status).toBe(400)
  })

  it('keeps one goal for both', async () => {
    await lea.send('post', `${path}/goal`, { goal: 'Cook on Sundays' })
    expect((await marco.get(path)).body.goal).toEqual({ text: 'Cook on Sundays', mine: false })
    await marco.send('post', `${path}/goal`, { goal: 'Lunch at home' })
    expect((await lea.get(path)).body.goal).toEqual({ text: 'Lunch at home', mine: false })
    expect((await step(lea, 'done')).body.step).toBe('done')
  })

  it('does not exist for a month that is not over', async () => {
    expect((await lea.get('/check-ins/2026-12')).status).toBe(404)
    expect((await lea.send('post', '/check-ins/2026-12/step', { step: 'review' })).status).toBe(404)
  })
})

describe('bills', () => {
  it('hides the answer about a subscription until both have given one', async () => {
    const spotify = async (who: Person) => (await who.get('/bills')).body.series.find((s: { merchantName: string }) => s.merchantName === 'Spotify')
    const { key, worth } = await spotify(lea)
    expect(worth).toEqual({ mine: null, partner: null, partnerAnswered: true })
    await lea.send('post', '/bills/worth', { key, score: 1 })
    expect((await spotify(lea)).worth).toEqual({ mine: 1, partner: 2, partnerAnswered: true })
  })
  it('confirms, dismisses, and resets a detected bill', async () => {
    const gym = async () => (await lea.get('/bills')).body.series.find((s: { merchantName: string }) => s.merchantName === 'Kraftwerk Gym')
    const { key } = await gym()
    await lea.send('post', '/bills/decision', { key, decision: 'confirm' })
    expect((await gym()).confirmed).toBe(true)
    await lea.send('post', '/bills/decision', { key, decision: 'dismiss' })
    expect(await gym()).toBeUndefined()
    await lea.send('post', '/bills/decision', { key, decision: 'reset' })
    expect((await gym()).confirmed).toBe(false)
  })
  it('adds, cancels, and removes a contract', async () => {
    const body = { name: 'Gym', endDate: '2027-01-31', noticeValue: 1, noticeUnit: 'months', seriesKey: null }
    expect((await lea.send('post', '/bills/contracts', body)).status).toBe(204)
    const find = async () => (await marco.get('/bills')).body.contracts.find((c: { name: string }) => c.name === 'Gym')
    const { id, state } = await find()
    expect(state).toMatchObject({ state: 'open', cancelBy: '2026-12-24', daysLeft: 14, reminder: 30 })
    await lea.send('post', `/bills/contracts/${id}/cancelled`, { cancelled: true })
    expect((await find()).state).toEqual({ state: 'waiting', expected: null })
    expect((await marco.send('delete', `/bills/contracts/${id}`)).status).toBe(204)
    expect((await lea.send('delete', `/bills/contracts/${id}`)).status).toBe(404)
  })
})

it('stores and changes scenarios', async () => {
  const input = { name: 'Less work', startBalance: 500000, changes: [{ type: 'add-monthly', label: 'Course', amount: -10000 }] }
  const { id } = (await lea.send('post', '/simulator/scenarios', input)).body
  expect((await marco.get('/simulator')).body.scenarios).toEqual([{ id, ...input }])
  await marco.send('put', `/simulator/scenarios/${id}`, { ...input, name: 'Later' })
  expect((await lea.get('/simulator')).body.scenarios[0].name).toBe('Later')
  expect((await lea.send('delete', `/simulator/scenarios/${id}`)).status).toBe(204)
})

it('starts the simulator from the same numbers as the month screen', async () => {
  const { base } = (await lea.get('/simulator')).body
  const last = base.months.at(-1).month
  const { history } = (await lea.get(`/overview/${last}`)).body
  const total = (amounts: Record<string, number>) => Object.values(amounts).reduce((a, b) => a + b, 0)
  expect(history.some((m: { private: number }) => m.private > 0)).toBe(true)
  expect(base.months.map((m: { month: string; income: Record<string, number>; categories: Record<string, number> }) => [m.month, total(m.income) - total(m.categories)]))
    .toEqual(history.map((m: { month: string; kept: number }) => [m.month, m.kept]))
})
