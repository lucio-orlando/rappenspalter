import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const idOf = async (amount: number, who: Person = home.lea) => (await who.get('/transactions')).body.rows.find((r: any) => r.amount === amount).id as string
const sortAs = async (categoryId: string, amount: number) => home.lea.send('post', '/transactions/category', { ids: [await idOf(amount)], categoryId, scope: 'one' })
const limit = (id: string, amount: unknown, who: Person = home.lea) => who.send('put', '/categories/limits', [{ id, amount }])
const limits = async (month = '2026-12', who: Person = home.lea) => (await who.get(`/overview/${month}`)).body.limits
const category = async (key: string) => (await home.lea.get('/categories')).body.find((c: any) => c.key === key)

/** 900 francs of groceries in the running month, one of them sorted into a subcategory, with 40 given back. */
const groceries = async () => {
  const id = await home.categoryId('groceries')
  const part = (await home.lea.send('post', '/categories', { name: 'Market', parentId: id })).body.id as string
  await home.importCsv(home.lea, 'lea', [row('2026-12-02', -60000, 'COOP AARAU'), row('2026-12-03', -34000, 'MARKT AM GRABEN'), row('2026-12-04', 4000, 'COOP AARAU')])
  await sortAs(id, -60000)
  await sortAs(part, -34000)
  await sortAs(id, 4000)
  return { id, part }
}

describe('limits', () => {
  it('a limit shows up when it is tight', async () => {
    const { id } = await groceries()
    expect(await limits()).toEqual([])
    expect((await limit(id, 100_000)).status).toBe(204)
    expect((await category('groceries')).limit).toBe(100_000)
    expect((await home.marco.get('/categories')).body.find((c: any) => c.id === id).limit).toBe(100_000)
    expect(await limits()).toEqual([{ categoryId: id, limit: 100_000, spent: 90_000, state: 'tight' }])
    await limit(id, 80_000)
    expect(await limits()).toEqual([{ categoryId: id, limit: 80_000, spent: 90_000, state: 'over' }])
    await limit(id, 200_000)
    expect(await limits()).toEqual([])
  })

  it('not for rent, not for a subcategory', async () => {
    const { part } = await groceries()
    for (const id of [await home.categoryId('housing'), await home.categoryId('income'), part]) {
      expect((await limit(id, 100_000)).body).toEqual({ code: 'invalid' })
    }
    const id = await home.categoryId('groceries')
    for (const amount of [0, -1, 1.5, 2_000_000_001, '100', undefined]) expect([amount, (await limit(id, amount)).status]).toEqual([amount, 400])
    expect((await limit(id, 2_000_000_000)).status).toBe(204)
    expect((await limit('00000000-0000-4000-8000-000000000000', 100)).status).toBe(404)
  })

  it('takes several at once, all or none', async () => {
    const [groceries, travel, housing] = [await home.categoryId('groceries'), await home.categoryId('travel'), await home.categoryId('housing')]
    const send = (...amounts: [string, number | null][]) => home.lea.send('put', '/categories/limits', amounts.map(([id, amount]) => ({ id, amount })))
    const stored = async () => [(await category('groceries')).limit, (await category('travel')).limit]
    expect((await send([groceries, 80_000], [travel, 20_000])).status).toBe(204)
    expect(await stored()).toEqual([80_000, 20_000])
    expect(await send([groceries, null], [housing, 100])).toMatchObject({ status: 400, body: { code: 'invalid' } })
    expect((await send([groceries, null], ['00000000-0000-4000-8000-000000000000', 100])).status).toBe(404)
    expect((await send()).status).toBe(400)
    expect(await stored()).toEqual([80_000, 20_000])
    expect((await send([groceries, null], [travel, 30_000])).status).toBe(204)
    expect(await stored()).toEqual([null, 30_000])
  })

  it('null takes it away', async () => {
    const { id } = await groceries()
    await limit(id, 80_000)
    expect((await limit(id, null)).status).toBe(204)
    expect((await category('groceries')).limit).toBeNull()
    expect(await limits()).toEqual([])
  })

  it('a hidden category stays quiet', async () => {
    const { id } = await groceries()
    await limit(id, 80_000)
    await home.lea.send('put', `/categories/${id}/hidden`, { hidden: true })
    expect(await limits()).toEqual([])
    expect((await category('groceries')).limit).toBe(80_000)
  })

  it('private spending is not in it', async () => {
    const { id } = await groceries()
    await limit(id, 100_000)
    await home.lea.send('post', '/transactions/visibility', { ids: [await idOf(-34000)], visibility: 'HIDDEN' })
    const seen = await limits()
    // 560 francs are left in sight, which is under 80 percent.
    expect(seen).toEqual([])
    expect(await limits('2026-12', home.marco)).toEqual(seen)
    await limit(id, 60_000)
    expect(await limits()).toEqual([{ categoryId: id, limit: 60_000, spent: 56_000, state: 'tight' }])
    expect(await limits('2026-12', home.marco)).toEqual(await limits())
  })
})
