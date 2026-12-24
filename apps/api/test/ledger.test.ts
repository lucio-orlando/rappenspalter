import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { guessMapping } from '@rappen/core'
import { type EmptyHousehold, emptyHousehold, IBAN, row, startWorld, type World } from './world.js'

let world: World
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
let home: EmptyHousehold
beforeEach(async () => { home = await emptyHousehold(world) })
const all = async (query = '') => (await home.lea.get(`/transactions${query}`)).body.rows as any[]

describe('files', () => {
  it('leaves out rows in another currency and says how many', async () => {
    const xml = home.files.toCamt053(IBAN, [row('2026-11-01', -1000, 'COOP'), { ...row('2026-11-02', -2000, 'BILLA WIEN'), currency: 'EUR' }])
    const { body } = await home.lea.upload('/imports', [['a.xml', xml]])
    expect(body.files[0]).toMatchObject({ status: 'ready', foreign: 1, counts: { rows: 1, fresh: 1 } })
    expect((await all()).map((r) => r.amount)).toEqual([-1000])
  })
  it('reads the encoding an XML file declares', async () => {
    const xml = home.files.toCamt053(IBAN, [row('2026-11-01', -1000, 'BÄCKEREI MÜLLER')]).toString().replace('UTF-8', 'ISO-8859-1')
    await home.lea.upload('/imports', [['a.xml', Buffer.from(xml, 'latin1')]])
    expect((await all())[0].text).toBe('BÄCKEREI MÜLLER')
  })
  it('remembers the IBAN for an account that had none', async () => {
    const other = 'CH9300762011623852957'
    const send = (day: string, plan: any[] = []) => home.lea.upload('/imports', [['a.xml', home.files.toCamt053(other, [row(day, -1000, 'COOP')])]], plan)
    expect((await send('2026-11-01', [{ accountId: home.accounts['lea'], mapping: null }])).status).toBe(201)
    expect((await send('2026-11-02')).body.files[0]).toMatchObject({ status: 'ready', accountId: home.accounts['lea'] })
  })
  it('keeps January when February is already here under the same reference', async () => {
    const rent = ['09', '10', '11'].map((m) => row(`2026-${m}-01`, -258000, 'LIVIA IMMOBILIEN MIETE', 'RF18'))
    await home.importCamt([rent[1]!])
    expect((await home.importCamt(rent)).body.total).toMatchObject({ fresh: 2, known: 1 })
  })
  it('puts a refund against the spending of its month, also across the new year', async () => {
    await home.importCamt([row('2026-10-31', -10000, 'ZALANDO SE'), row('2026-11-01', 10000, 'ZALANDO SE'), row('2026-11-30', -3000, 'ZALANDO SE')])
    expect([await home.spending('2026-10'), await home.spending('2026-11')]).toEqual([10000, -7000])
  })
})

describe('card bills', () => {
  const bill = [row('2026-11-05', -11000, 'VISECA PAYMENT SERVICES')]
  const purchases = [row('2026-10-05', -9000, 'ZALANDO SE'), row('2026-10-20', -2000, 'TIBITS AARAU')]

  it('are covered by purchases of the weeks before, not by any purchase before and after', async () => {
    await home.importCsv(home.lea, 'visa', [row('2026-06-05', -900, 'ZALANDO SE'), row('2026-12-08', -900, 'ZALANDO SE')])
    await home.importCsv(home.lea, 'lea', bill)
    expect(await home.spending('2026-11')).toBe(11000)
  })

  it('are matched again after somebody called them a transfer and took it back', async () => {
    await home.importCsv(home.lea, 'lea', bill)
    const [{ id }] = await all()
    await home.lea.send('post', '/transactions/transfer', { ids: [id] })
    expect(await home.spending('2026-11')).toBe(0)
    await home.lea.send('post', '/transactions/not-transfer', { ids: [id] })
    expect(await home.spending('2026-11')).toBe(11000)
    await home.importCsv(home.lea, 'visa', purchases)
    expect([await home.spending('2026-10'), await home.spending('2026-11')]).toEqual([11000, 0])
  })
})

describe('what the api refuses', () => {
  it('splits that point in both directions or are empty, and ranges that contain nothing', async () => {
    await home.importCamt([row('2026-11-01', -1000, 'COOP CITY')])
    const [{ id }] = await all()
    const categoryId = await home.categoryId('gifts')
    for (const amounts of [[-1500, 500], [-1000, 0]]) {
      expect((await home.lea.send('put', `/transactions/${id}/splits`, amounts.map((amount) => ({ amount, categoryId })))).status).toBe(422)
    }
    expect((await home.lea.send('post', '/transactions/category', { ids: [id], categoryId, scope: 'always', range: { min: 500, max: 100 } })).status).toBe(400)
  })

  it('an Undo with parts that no split could have, or for a row that is a transfer by now', async () => {
    await home.importCamt([row('2026-11-01', -5000, 'COOP CITY')])
    const [{ id }] = await all()
    const categoryId = await home.categoryId('gifts')
    const undo = async (amounts: number[]) => {
      const after = (await all())[0].splits.map((s: any) => `${s.amount}:${s.categoryId ?? ''}`).join(' ')
      return (await home.lea.send('post', '/transactions/undo', { kind: 'rows', ruleId: null, rows: [{ id, visibility: null, after, splits: amounts.map((amount) => ({ amount, categoryId, source: 'MANUAL' })) }] })).status
    }
    expect([await undo([-205000, 200000]), await undo([-5000, 0])]).toEqual([422, 422])
    expect(await undo([-2000, -3000])).toBe(204)
    await home.lea.send('post', '/transactions/transfer', { ids: [id] })
    expect(await undo([-5000])).toBe(400)
  })

  it('an opinion on a bill that is no subscription', async () => {
    await home.importCamt(['08', '09', '10', '11'].flatMap((m) => [row(`2026-${m}-01`, -258000, 'LIVIA IMMOBILIEN MIETE'), row(`2026-${m}-03`, -2090, 'NETFLIX.COM')]))
    const { series } = (await home.lea.get('/bills')).body
    const answer = async (name: RegExp) => (await home.lea.send('post', '/bills/worth', { key: series.find((s: any) => name.test(s.merchantName)).key, score: 0 })).status
    expect([await answer(/netflix/i), await answer(/livia/i)]).toEqual([204, 404])
  })

  it('the same watched category twice', async () => {
    await home.importCamt(['08', '09', '10', '11'].map((m) => row(`2026-${m}-01`, -9000, 'ZALANDO')))
    const [shopping, gifts] = [await home.categoryId('shopping'), await home.categoryId('gifts')]
    expect((await home.lea.send('post', '/savings/experiments', { title: 'x', categoryId: shopping, watchedCategoryIds: [gifts, gifts], suggestionKey: null })).status).toBe(400)
  })
})

it('tells whose account a row is on, whatever the account is called', async () => {
  await home.importCsv(home.marco, 'marco', [row('2026-11-01', -1000, 'COOP')])
  await home.importCsv(home.lea, 'lea', [row('2026-11-02', -2000, 'COOP')])
  await home.importCamt([row('2026-11-03', -3000, 'COOP')])
  expect((await all()).map((r) => [r.amount, r.owner])).toEqual([[-3000, 'both'], [-2000, 'me'], [-1000, 'partner']])
})

it('works with an account that has no rows at all', async () => {
  for (const path of ['/months', '/review', '/bills', '/savings', '/simulator', '/transactions', '/check-ins/2026-11', '/overview/2026-11']) {
    // Without a single row there is no month to show, and the web app says what to do first.
    expect([path, (await home.lea.get(path)).status]).toEqual([path, path.startsWith('/overview') ? 404 : 200])
  }
})

it('has no page for a month in which somebody only has private rows', async () => {
  await home.importCsv(home.lea, 'lea', [row('2026-06-05', -100, 'MIGROS AARAU'), row('2026-08-05', -9000, 'UHREN BUCHER'), row('2026-10-05', -200, 'MIGROS AARAU'), row('2026-04-05', -9000, 'UHREN BUCHER')])
  const [late, early] = ['2026-08', '2026-04'].map(async (month) => (await all(`?month=${month}`))[0]!.id)
  const ids = [await late!, await early!]
  for (const visibility of ['HIDDEN', 'TOTAL_ONLY']) {
    await home.lea.send('post', '/transactions/visibility', { ids, visibility })
    for (const who of [home.lea, home.marco]) for (const month of ['2026-08', '2026-04']) expect([visibility, month, (await who.get(`/overview/${month}`)).status]).toEqual([visibility, month, 404])
  }
})

it('offers no month and no year that only has a bill the partner cannot see', async () => {
  await home.importCsv(home.lea, 'visa', [row('2026-06-20', -9000, 'ZALANDO SE')])
  await home.importCsv(home.lea, 'lea', [row('2026-07-05', -9000, 'VISECA PAYMENT SERVICES')])
  expect((await all('?month=2026-07')).map((r) => r.type)).toEqual(['card-bill'])
  const { months, years } = (await home.marco.get('/months')).body
  expect([months.map((m: { month: string }) => m.month), years]).toEqual([['2026-06'], ['2026']])
  expect((await home.marco.get('/overview/2026-07')).status).toBe(404)
  // A bill of January for December.
  await world.prisma.transaction.updateMany({ where: { date: '2026-06-20' }, data: { date: '2025-12-20' } })
  await world.prisma.transaction.updateMany({ where: { date: '2026-07-05' }, data: { date: '2026-01-05' } })
  expect((await home.marco.get('/months')).body.years).toEqual(['2025'])
  expect([(await home.marco.get('/years/2026')).status, (await home.marco.get('/years/2025')).status]).toEqual([404, 200])
})

it('stays quick with many rows and contracts', async () => {
  const days = Array.from({ length: 28 }, (_, i) => String(i + 1).padStart(2, '0'))
  const rows = Array.from({ length: 12000 }, (_, i) => row(`2026-${String((i % 11) + 1).padStart(2, '0')}-${days[i % 28]}`, -100 - (i % 977), `SHOP ${i % 200}`))
  const bills = Array.from({ length: 11 }, (_, m) => row(`2026-${String(m + 1).padStart(2, '0')}-03`, -2090, 'NETFLIX.COM'))
  const content = home.files.toBankCsv('x', [...rows, ...bills])
  await home.lea.upload('/imports', [['a.csv', content]], [{ accountId: home.accounts['joint']!, mapping: guessMapping(content.toString('latin1'), 'windows-1252') }])
  const { series } = (await home.lea.get('/bills')).body
  const { key } = series.find((s: any) => /netflix/i.test(s.merchantName))
  for (let i = 0; i < 4; i++) await home.lea.send('post', '/bills/contracts', { name: `c${i}`, endDate: '2027-05-31', noticeValue: 1, noticeUnit: 'months', seriesKey: key })
  const started = performance.now()
  expect((await home.lea.get('/bills')).body.contracts).toHaveLength(4)
  expect(performance.now() - started).toBeLessThan(1200)
}, 60_000)
