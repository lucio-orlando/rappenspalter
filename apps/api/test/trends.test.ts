import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CategoryDto, TrendDto, TrendsDto } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

// The app of the tests lives in December 2026.
const trends = async (query = '', who: Person = home.lea) => (await who.get(`/trends${query}`)).body as TrendsDto
const trend = async (id: string, query = '', who: Person = home.lea) => (await who.get(`/trends/${id}${query}`)).body as TrendDto
const idOf = async (amount: number, who: Person) => (await who.get('/transactions')).body.rows.find((r: any) => r.amount === amount).id as string
const sort = async (categoryId: string, amount: number, who: Person = home.lea) => who.send('post', '/transactions/category', { ids: [await idOf(amount, who)], categoryId, scope: 'one' })

describe('trends', () => {
  it('shows finished months as Month does, the same to both', async () => {
    await home.importCamt([row('2026-08-02', -20_000, 'BERGHAUS'), row('2026-10-02', -30_000, 'BERGHAUS'), row('2026-11-25', 800_000, 'SALAER MUSTER AG'), row('2026-11-02', -40_000, 'BERGHAUS'), row('2026-12-02', -5_000, 'BERGHAUS')])
    const travel = await home.categoryId('travel')
    for (const amount of [-20_000, -30_000, -40_000, -5_000]) await sort(travel, amount)
    const got = await trends()
    expect(got).toEqual(await trends('', home.marco))
    expect(got.months.map((m) => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11'])
    expect(got.months.at(-1)).toEqual((await home.lea.get('/overview/2026-11')).body.totals)
    expect(got).toMatchObject({ missing: ['2026-09'], available: 3, categories: [{ categoryId: travel, amounts: [20_000, 0, 30_000, 40_000], change: null }] })
    expect((await trends('?months=3')).months).toHaveLength(3)
  })

  it('goes down to subcategories and shops, and adds up', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-02', -30_000, 'BERGHAUS'), row('2026-11-02', -40_000, 'BERGHAUS')])
    const all = (await home.lea.get('/categories')).body as CategoryDto[]
    const travel = all.find((c) => c.key === 'travel')!
    const part = all.find((c) => c.parentId === travel.id)!
    await sort(travel.id, -30_000)
    await sort(part.id, -40_000)
    const got = await trend(travel.id)
    expect(got.amounts).toEqual([30_000, 40_000])
    expect(got.parts).toEqual([{ categoryId: part.id, amounts: [0, 40_000] }, { categoryId: travel.id, amounts: [30_000, 0] }])
    expect(got.shops).toMatchObject([{ count: 2, amounts: [30_000, 40_000] }])
    expect((await trend(part.id)).amounts).toEqual([0, 40_000])
  })

  it('a private row of the partner is nowhere, not even its shop or its month', async () => {
    const travel = await home.categoryId('travel')
    await home.importCsv(home.lea, 'lea', [row('2026-10-02', -30_000, 'BERGHAUS')])
    await sort(travel, -30_000)
    const without = [await trends(), await trend(travel)]
    await home.importCsv(home.marco, 'marco', [row('2026-07-03', -7_000, 'GEHEIMLADEN'), row('2026-10-03', -9_000, 'GEHEIMLADEN')])
    for (const amount of [-7_000, -9_000]) {
      await sort(travel, amount, home.marco)
      await home.marco.send('post', '/transactions/visibility', { ids: [await idOf(amount, home.marco)], visibility: 'HIDDEN' })
    }
    for (const who of [home.lea, home.marco]) expect([await trends('', who), await trend(travel, '', who)]).toEqual(without)
  })

  it('says not found for what is no spending or not theirs, and invalid for a strange period', async () => {
    for (const id of [await home.categoryId('income'), '00000000-0000-4000-8000-000000000000']) expect((await home.lea.get(`/trends/${id}`)).status).toBe(404)
    for (const months of ['0', 'x', '1000']) expect((await home.lea.get(`/trends?months=${months}`)).status).toBe(400)
    expect(await trends()).toEqual({ months: [], missing: [], categories: [], available: 0 })
  })
})
