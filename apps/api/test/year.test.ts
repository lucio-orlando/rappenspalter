import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { monthsUpTo, type YearDto } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

// The app of the tests lives in December 2026.
const year = async (of = '2026', who: Person = home.lea) => (await who.get(`/years/${of}`)).body as YearDto
const idOf = async (amount: number, who: Person = home.lea) => (await who.get('/transactions')).body.rows.find((r: any) => r.amount === amount).id as string
const sortAs = async (key: string, amount: number, who: Person = home.lea) =>
  who.send('post', '/transactions/category', { ids: [await idOf(amount, who)], categoryId: await home.categoryId(key), scope: 'one' })
const hide = async (amount: number, visibility: string, who: Person = home.lea) =>
  who.send('post', '/transactions/visibility', { ids: [await idOf(amount, who)], visibility })
/** Both finish the check-in of a month, and give these scores to these rows. */
const checkIn = async (month: string, scores: [rowId: string, lea: number, marco: number][] = []) => {
  for (const [name, mine] of [['lea', 1], ['marco', 2]] as const) {
    const { id: userId } = await world.prisma.user.findUniqueOrThrow({ where: { email: `${name}@example.com` }, select: { id: true } })
    const { id: checkInId } = await world.prisma.checkIn.create({ data: { householdId: home.householdId, userId, month, seed: 1, ratedAt: new Date() } })
    await world.prisma.rating.createMany({ data: scores.map((s) => ({ checkInId, userId, transactionId: s[0], score: s[mine] })) })
  }
}

describe('the year', () => {
  it('adds up its months as Month shows them', async () => {
    await home.importCamt([row('2025-12-25', -77_700, 'VERMIETER'), row('2026-03-25', 800_000, 'SALAER MUSTER AG'), row('2026-03-02', -200_000, 'VERMIETER'), row('2026-05-02', -30_000, 'VERMIETER'), row('2026-12-02', -5_000, 'KIOSK')])
    await home.importCsv(home.lea, 'lea', [row('2026-03-10', -10_000, 'MIGROS'), row('2026-05-10', -50_000, 'BROKER')])
    await sortAs('income', 800_000)
    await sortAs('invested', -50_000)
    const got = await year()
    expect(got).toEqual(await year('2026', home.marco))
    // December is not over yet, and April has no row.
    expect(got.months.map((m) => m.month)).toEqual(['2026-03', '2026-05'])
    for (const m of got.months) expect(m).toEqual((await home.lea.get(`/overview/${m.month}`)).body.totals)
    expect(got).toMatchObject({ year: '2026', complete: false, running: true, years: ['2025', '2026'], changes: null, worth: [], proven: 0, tags: [] })
    expect(got.totals).toEqual({ income: 800_000, spending: 240_000, kept: 560_000, invested: 50_000 })
    expect(await year('2025')).toMatchObject({ complete: false, running: false, totals: { kept: -77_700 }, years: ['2025', '2026'] })
    expect((await home.lea.get('/months')).body.years).toEqual(['2025', '2026'])
  })

  it('is complete with all twelve months', async () => {
    await home.importCamt(monthsUpTo('2025-12', 12).map((m) => row(`${m}-05`, -1_000, `LADEN ${m}`)))
    expect(await year('2025')).toMatchObject({ complete: true, running: false, totals: { kept: -12_000 } })
  })

  it('a private row changes nothing until its month is closed', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-02', -10_000, 'MIGROS')])
    await home.importCsv(home.marco, 'marco', [row('2026-10-03', -20_000, 'COOP'), row('2026-10-04', -4_000, 'GEHEIMLADEN')])
    await sortAs('gifts', -4_000, home.marco)
    await hide(-4_000, 'HIDDEN', home.marco)
    const without = await year()
    await hide(-4_000, 'TOTAL_ONLY', home.marco)
    expect(await year()).toEqual(without)
    expect(await year('2026', home.marco)).toEqual(without)
    expect(without.totals).toMatchObject({ spending: 30_000, kept: -30_000 })
    await checkIn('2026-10')
    const closed = await year()
    expect(closed.totals).toMatchObject({ spending: 34_000, kept: -34_000 })
    expect(closed).toEqual(await year('2026', home.marco))
  })

  it('is not there for a year without a finished month', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-12-02', -10_000, 'MIGROS')])
    for (const what of ['2026', '2027', '2025', '20x6', '0000', '2026-11', 'x', '%00']) {
      expect([what, (await home.lea.get(`/years/${what}`)).status]).toEqual([what, 404])
    }
    expect((await home.lea.get('/months')).body.years).toEqual([])
  })

  it('compares with the year before', async () => {
    const months = ['09', '10', '11']
    await home.importCsv(home.lea, 'lea', [
      ...months.map((m) => row(`2025-${m}-02`, -10_000 - Number(m), 'BERGHAUS')),
      ...months.map((m) => row(`2026-${m}-02`, -30_000 - Number(m), 'BERGHAUS')),
    ])
    const ids = (await home.lea.get('/transactions')).body.rows.map((r: any) => r.id)
    const travel = await home.categoryId('travel')
    await home.lea.send('post', '/transactions/category', { ids, categoryId: travel, scope: 'one' })
    expect((await year()).changes).toEqual({ months: 3, changes: [{ categoryId: travel, actual: 90_030, before: 30_030, difference: 60_000 }], unsorted: 0 })
    expect((await year('2025')).changes).toBeNull()
  })

  it('a private row of the partner changes neither what changed nor what was worth it', async () => {
    await home.importCsv(home.lea, 'lea', [
      ...['09', '10', '11'].flatMap((m) => [row(`2025-${m}-02`, -10_000 - Number(m), 'BERGHAUS'), row(`2026-${m}-02`, -30_000 - Number(m), 'BERGHAUS')]),
      ...[3, 4, 5].map((d) => row(`2026-10-0${d}`, -2_000 - d, 'BERGHAUS')),
    ])
    const travel = await home.categoryId('travel')
    const rows = (await home.lea.get('/transactions')).body.rows as { id: string; date: string }[]
    await home.lea.send('post', '/transactions/category', { ids: rows.map((r) => r.id), categoryId: travel, scope: 'one' })
    await checkIn('2026-10', rows.filter((r) => r.date.startsWith('2026-10')).map((r): [string, number, number] => [r.id, 2, 2]))
    const seen = async () => (({ changes, worth }) => ({ changes, worth }))(await year())
    const without = await seen()
    expect([without.changes?.changes.length, without.worth.length]).toEqual([1, 1])
    await home.importCsv(home.marco, 'marco', [row('2026-10-09', -50_000, 'BERGHAUS')])
    await sortAs('travel', -50_000, home.marco)
    // Shared, the row moves both, so this would notice it.
    const shared = await seen()
    expect(shared.changes).not.toEqual(without.changes)
    expect(shared.worth).not.toEqual(without.worth)
    for (const visibility of ['TOTAL_ONLY', 'HIDDEN']) {
      expect((await hide(-50_000, visibility, home.marco)).status).toBe(200)
      expect([visibility, await seen()]).toEqual([visibility, without])
    }
  })

  it('lists what was worth it, from the check-ins of that year', async () => {
    const days = [1, 2, 3, 4]
    await home.importCsv(home.lea, 'lea', [
      ...days.map((d) => row(`2025-11-0${d}`, -1_000 - d, 'STARBUCKS')),
      ...days.map((d) => row(`2026-10-0${d}`, -2_000 - d, 'TIBITS')),
      row('2026-11-05', -7_000, 'TIBITS'), row('2026-11-06', 500, 'TIBITS'),
    ])
    const rows = (await home.lea.get('/transactions')).body.rows as { id: string; amount: number; date: string }[]
    const scored = (month: string, lea: number, marco: number) => rows.filter((r) => r.date.startsWith(month)).map((r): [string, number, number] => [r.id, lea, marco])
    await checkIn('2025-11', scored('2025-11', 0, 0))
    expect((await year()).worth).toEqual([])
    await checkIn('2026-10', scored('2026-10', 2, 2))
    // 80.10 in October and 70 in November, less the 5 given back.
    expect((await year()).worth).toEqual([{ merchantName: 'Tibits', verdict: 'keep', spent: 14_510 }])
    expect((await year('2025')).worth).toEqual([{ merchantName: 'Starbucks', verdict: 'cut', spent: 4_010 }])
    expect((await year('2026', home.marco)).worth).toEqual((await year()).worth)
  })

  it('counts only the spending parts of a split row as worth it', async () => {
    await home.importCsv(home.lea, 'lea', [1, 2, 3, 4].map((d) => row(`2026-10-0${d}`, -2_000 - d, 'TIBITS')))
    const rows = (await home.lea.get('/transactions')).body.rows as { id: string; amount: number }[]
    await checkIn('2026-10', rows.map((r): [string, number, number] => [r.id, 2, 2]))
    const split = rows.find((r) => r.amount === -2_004)!
    const parts = [{ amount: -1_500, categoryId: await home.categoryId('restaurants') }, { amount: -504, categoryId: await home.categoryId('invested') }]
    expect((await home.lea.send('put', `/transactions/${split.id}/splits`, parts)).status).toBeLessThan(300)
    expect((await year()).worth).toEqual([{ merchantName: 'Tibits', verdict: 'keep', spent: 7_506 }])
  })

  it('counts a check-in of December for its year, also when it was finished in January', async () => {
    await home.importCsv(home.lea, 'lea', [...[1, 2, 3, 4].map((d) => row(`2025-12-0${d}`, -2_000 - d, 'TIBITS')), row('2026-02-01', -1_000, 'TIBITS')])
    const rows = (await home.lea.get('/transactions')).body.rows as { id: string; date: string }[]
    await checkIn('2025-12', rows.filter((r) => r.date.startsWith('2025')).map((r): [string, number, number] => [r.id, 0, 0]))
    await world.prisma.checkIn.updateMany({ data: { ratedAt: new Date('2026-01-04T10:00:00Z') } })
    expect((await year('2025')).worth).toEqual([{ merchantName: 'Tibits', verdict: 'cut', spent: 8_010 }])
    expect((await year()).worth).toEqual([])
  })

  it('counts the whole run of a proven experiment in the year it ended', async () => {
    await home.importCsv(home.lea, 'lea', monthsUpTo('2026-02', 8).map((m) => row(`${m}-05`, m < '2025-12' ? -50_000 - Number(m.slice(5)) : -20_000 - Number(m.slice(5)), 'MIGROS')))
    const ids = (await home.lea.get('/transactions')).body.rows.map((r: any) => r.id)
    const categoryId = await home.categoryId('groceries')
    await home.lea.send('post', '/transactions/category', { ids, categoryId, scope: 'one' })
    await world.prisma.experiment.create({ data: { householdId: home.householdId, title: 'x', categoryId, status: 'RUNNING', startMonth: '2025-12', watchedCategoryIds: [], decidedOn: '2025-12-01' } })
    const { measured } = (await home.lea.get('/savings')).body
    expect(measured).toBeGreaterThan(80_000)
    expect((await year()).proven).toBe(measured)
    expect((await year('2025')).proven).toBe(0)
  })

  it('adds up tags from the shared spending of that year', async () => {
    await home.importCsv(home.lea, 'lea', [row('2025-12-20', -5_000, 'HOTEL ALT'), row('2026-07-02', -30_000, 'ALBERGO ROMA'), row('2026-07-03', -1_000, 'KIOSK')])
    await home.importCsv(home.marco, 'marco', [row('2026-07-04', -8_000, 'TRATTORIA'), row('2026-07-05', -900, 'GEHEIM')])
    const tag = async (name: string, who: Person, amounts: number[]) => {
      const { id } = (await who.send('post', '/tags', { name })).body
      await who.send('post', `/tags/${id}/rows`, { add: await Promise.all(amounts.map((a) => idOf(a, who))), remove: [] })
      return id as string
    }
    const italy = await tag('Italy', home.lea, [-5_000, -30_000])
    await home.lea.send('post', `/tags/${italy}/rows`, { add: [await idOf(-8_000)], remove: [] })
    const own = await tag('Only mine', home.marco, [-900])
    await hide(-900, 'HIDDEN', home.marco)
    await tag('Small', home.lea, [-1_000])
    await hide(-1_000, 'TOTAL_ONLY')
    const got = await year()
    expect(got.tags).toEqual([{ id: italy, name: 'Italy', total: 38_000 }])
    expect((await year('2026', home.marco)).tags).toEqual(got.tags)
    expect(JSON.stringify(got)).not.toContain(own)
    expect((await year('2025')).tags).toEqual([{ id: italy, name: 'Italy', total: 5_000 }])
  })
})
