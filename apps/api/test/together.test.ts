import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { type EmptyHousehold, emptyHousehold, row, startWorld, type World } from './world.js'

/** Double clicks, and two people who do the same thing at the same moment. */
let world: World
beforeAll(async () => {
  world = await startWorld(false)
  await new Promise<void>((ready) => (world.server.listening ? ready() : world.server.listen(0, '127.0.0.1', () => ready())))
})
afterAll(() => world.stop())

let home: EmptyHousehold
beforeEach(async () => { home = await emptyHousehold(world) })
const times = <T>(n: number, work: (i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => work(i)))
const monthly = (text: string, amount: number) => ['07', '08', '09', '10', '11'].map((m) => row(`2026-${m}-03`, amount, text))

it('imports the same statement once', async () => {
  const rows = Array.from({ length: 300 }, (_, i) => row(`2026-11-${String((i % 28) + 1).padStart(2, '0')}`, -100 - i, `LADEN ${i}`))
  const results = await times(6, (i) => home.importCamt(rows, '/imports', i % 2 ? home.lea : home.marco))
  expect(results.map((r) => r.body.total.fresh).sort((a, b) => b - a)).toEqual([300, 0, 0, 0, 0, 0])
  expect(await world.prisma.transaction.count()).toBe(300)
})

it('takes an import back once', async () => {
  const { body } = await home.importCamt([row('2026-11-01', -100, 'COOP')])
  const id = (body.files[0] as { batchId: string }).batchId
  expect((await times(4, () => home.lea.send('delete', `/imports/${id}`))).map((r) => r.status).sort()).toEqual([204, 404, 404, 404])
})

it('confirms a bill once', async () => {
  await home.importCamt(monthly('NETFLIX.COM', -2090))
  const { key } = (await home.lea.get('/bills')).body.series[0]
  const answers = await times(5, (i) => (i % 2 ? home.lea : home.marco).send('post', '/bills/decision', { key, decision: 'confirm' }))
  expect(answers.map((a) => a.status)).toEqual([204, 204, 204, 204, 204])
  expect(await world.prisma.recurringSeries.count()).toBe(1)
})

it('runs one experiment per category', async () => {
  await home.importCamt(monthly('ZALANDO', -9000))
  const input = { title: 'x', categoryId: await home.categoryId('shopping'), watchedCategoryIds: [], suggestionKey: null }
  const answers = await times(4, (i) => (i % 2 ? home.lea : home.marco).send('post', '/savings/experiments', input))
  expect(answers.map((a) => a.status).sort()).toEqual([204, 409, 409, 409])
})

it('adds an account once', async () => {
  const input = { name: 'New', kind: 'BANK', owner: 'both', iban: 'CH93 0076 2011 6238 5295 7' }
  expect((await times(4, () => home.lea.send('post', '/accounts', input))).map((a) => a.status).sort()).toEqual([201, 400, 400, 400])
})

it('deletes a contract once', async () => {
  await home.lea.send('post', '/bills/contracts', { name: 'x', endDate: '2027-05-31', noticeValue: 1, noticeUnit: 'months', seriesKey: null })
  const { id } = await world.prisma.contract.findFirstOrThrow()
  expect((await times(4, () => home.lea.send('delete', `/bills/contracts/${id}`))).map((a) => a.status).sort()).toEqual([204, 404, 404, 404])
})

describe('the check-in', () => {
  beforeEach(async () => {
    await home.importCamt(Array.from({ length: 28 }, (_, i) => row(`2026-11-${String(i + 1).padStart(2, '0')}`, -1000 - i * 10, 'TIBITS AARAU')))
  })
  const go = (who: EmptyHousehold['lea'], step: string) => who.send('post', '/check-ins/2026-11/step', { step })

  it('opens once, and gives both the same purchases when both start together', async () => {
    const opened = await times(6, (i) => go(i % 2 ? home.lea : home.marco, 'rate'))
    expect(opened.map((r) => r.status)).toEqual(opened.map(() => 200))
    const lists = opened.map((r) => r.body.purchases.map((p: { row: { id: string } }) => p.row.id).join())
    expect(new Set(lists).size).toBe(1)
    expect(await world.prisma.checkIn.count()).toBe(2)
  })

  it('keeps one goal when both write at once', async () => {
    await go(home.lea, 'rate')
    await go(home.marco, 'rate')
    await world.prisma.checkIn.updateMany({ data: { ratedAt: new Date() } })
    const answers = await times(8, (i) => (i % 2 ? home.lea : home.marco).send('post', '/check-ins/2026-11/goal', { goal: `Goal ${i}` }))
    expect(answers.map((a) => a.status)).toEqual(answers.map(() => 200))
    expect(await world.prisma.checkIn.count({ where: { goal: { not: null } } })).toBe(1)
  })
})

it('links a transfer to one partner', async () => {
  await home.importCsv(home.marco, 'marco', [row('2026-11-11', -20000, 'UEBERTRAG')])
  await home.importCamt([row('2026-11-11', 20000, 'FERIEN'), row('2026-11-13', 20000, 'FERIEN')])
  const { row: out, candidates } = (await home.marco.get('/review')).body.transfers[0]
  const answers = await times(4, (i) => home.marco.send('post', `/transactions/${out.id}/peer`, { peerId: candidates[i % 2].id }))
  expect(answers.map((a) => a.status).sort()).toEqual([204, 400, 400, 400])
  expect(await world.prisma.transaction.count({ where: { transferPeerId: { not: null } } })).toBe(2)
})

it('never makes a private row a transfer', async () => {
  for (let i = 0; i < 5; i++) {
    await home.importCsv(home.lea, 'lea', [row(`2026-11-1${i}`, -5000 - i, 'BLUMEN')])
    const { id } = await world.prisma.transaction.findFirstOrThrow({ where: { amount: -5000 - i } })
    await Promise.all([
      home.lea.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' }),
      home.lea.send('post', '/transactions/transfer', { ids: [id] }),
    ])
  }
  expect(await world.prisma.transaction.count({ where: { kind: 'TRANSFER', visibility: 'HIDDEN' } })).toBe(0)
})
