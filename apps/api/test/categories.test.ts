import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const add = async (body: object) => home.lea.send('post', '/categories', body)
const list = async (who = home.lea) => (await who.get('/categories')).body as { id: string; key: string; name: string; kind: string; parentId: string | null; hidden: boolean }[]
const sort = (id: string, categoryId: string, scope = 'one') => home.lea.send('post', '/transactions/category', { ids: [id], categoryId, scope })
const rowsOf = async (query = '') => (await home.lea.get(`/transactions${query}`)).body
const month = async () => (await home.lea.get('/overview/2026-11')).body
const find = async (shop: string) => (await rowsOf()).rows.find((r: any) => r.merchantName === shop)

describe('own categories', () => {
  it('can be added, renamed, and are the same for both people', async () => {
    const { status, body } = await add({ name: ' Dog ', kind: 'FLEXIBLE', parentId: null })
    expect([status, body]).toEqual([201, expect.objectContaining({ name: 'Dog', kind: 'FLEXIBLE', parentId: null })])
    expect((await home.marco.send('put', `/categories/${body.id}`, { name: 'Bello' })).status).toBe(204)
    expect((await list()).find((c) => c.id === body.id)?.name).toBe('Bello')
    expect((await home.lea.send('put', `/categories/${await home.categoryId('gifts')}`, { name: 'Presents' })).status).toBe(204)
    expect((await list(home.marco)).find((c) => c.key === 'gifts')?.name).toBe('Presents')
  })

  it('hidden by one while the other renames it, the new name stays', async () => {
    const [main, part] = [await home.categoryId('car'), await home.categoryId('car.fuel')]
    const hide = (id: string, hidden: boolean) => home.lea.send('put', `/categories/${id}/hidden`, { hidden })
    const state = async () => (await list()).filter((c) => c.id === main || c.id === part).map((c) => [c.name, c.hidden])
    // What Lea's screen still shows as "Car" is called something else by now.
    await home.marco.send('put', `/categories/${main}`, { name: 'Bus' })
    expect((await hide(main, true)).status).toBe(204)
    expect((await hide(part, true)).status).toBe(204)
    await home.marco.send('put', `/categories/${part}`, { name: 'Diesel' })
    expect(await state()).toEqual([['Bus', true], ['Diesel', true]])
    // Inside a hidden one it would not be offered, so that one comes back with it.
    expect((await hide(part, false)).status).toBe(204)
    expect(await state()).toEqual([['Bus', false], ['Diesel', false]])
    expect((await hide(await home.categoryId('income'), true)).body).toEqual({ code: 'invalid' })
  })

  it('count like the others', async () => {
    const dog = (await add({ name: 'Dog', kind: 'FIXED', parentId: null })).body.id
    await home.importCsv(home.lea, 'lea', [row('2026-11-03', -8000, 'TIERARZT MUSTER')])
    await sort((await rowsOf()).rows[0].id, dog)
    expect((await month()).totals).toMatchObject({ fixed: 8000, flexible: 0 })
    expect((await month()).breakdown).toEqual([{ categoryId: dog, amount: 8000, usual: null }])
  })

  it('never have the same name twice in one place, also when both add it at once', async () => {
    const answers = await Promise.all([add({ name: 'Dog', kind: 'FIXED', parentId: null }), add({ name: 'dog', kind: 'FLEXIBLE', parentId: null })])
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409])
    expect(answers.find((a) => a.status === 409)!.body).toEqual({ code: 'name-taken' })
    const id = answers.find((a) => a.status === 201)!.body.id
    expect((await home.lea.send('put', `/categories/${id}`, { name: 'TRAVEL' })).body).toEqual({ code: 'name-taken' })
  })

  it('refuse what makes no sense', async () => {
    for (const body of [{ name: ' ', kind: 'FIXED', parentId: null }, { name: 'x', kind: 'INCOME', parentId: null }, { name: 'x', kind: 'INVESTED', parentId: null }, { name: 'x'.repeat(41), kind: 'FIXED', parentId: null }]) {
      expect((await add(body)).status).toBe(400)
    }
    expect((await add({ name: 'x', parentId: '00000000-0000-4000-8000-000000000000' })).status).toBe(404)
  })
})

describe('subcategories', () => {
  const trip = async () => {
    const travel = await home.categoryId('travel')
    const hotel = (await add({ name: 'Hut', parentId: travel })).body
    const flights = (await add({ name: 'Ferry', parentId: travel })).body
    await home.importCsv(home.lea, 'lea', [row('2026-11-03', -30000, 'ALPENBLICK'), row('2026-11-04', -20000, 'AEROPLANO'), row('2026-11-05', -5000, 'SOUVENIRLADEN')])
    await sort((await find('Alpenblick')).id, hotel.id)
    await sort((await find('Aeroplano')).id, flights.id)
    await sort((await find('Souvenirladen')).id, travel)
    return { travel, hotel, flights }
  }

  it('take their kind from above and go one level deep', async () => {
    const { travel, hotel } = await trip()
    expect(hotel).toMatchObject({ kind: 'FLEXIBLE', parentId: travel })
    expect((await add({ name: 'Breakfast', parentId: hotel.id })).status).toBe(400)
    // The same name in another place is fine.
    expect((await add({ name: 'Hut', parentId: await home.categoryId('gifts') })).status).toBe(201)
  })

  it('are added up in the month', async () => {
    const { travel } = await trip()
    const { breakdown, totals } = await month()
    expect(breakdown).toEqual([{ categoryId: travel, amount: 55000, usual: null }])
    expect(totals).toMatchObject({ flexible: 55000, unsorted: 0 })
  })

  it('show up when the category is opened', async () => {
    const { travel, hotel, flights } = await trip()
    const opened = await rowsOf(`?category=${travel}&month=2026-11`)
    expect([opened.count, opened.total]).toEqual([3, -55000])
    expect(opened.parts).toEqual([{ categoryId: hotel.id, total: -30000 }, { categoryId: flights.id, total: -20000 }, { categoryId: travel, total: -5000 }])
    const one = await rowsOf(`?category=${hotel.id}`)
    expect([one.count, one.total, one.parts]).toEqual([1, -30000, []])
    expect((await rowsOf(`?category=${await home.categoryId('gifts')}`)).parts).toEqual([])
  })

  it('are in the file that is saved', async () => {
    const { travel } = await trip()
    const { text } = await home.lea.raw(`/transactions/export?category=${travel}`)
    expect(text.trim().split('\r\n')).toHaveLength(4)
    expect(text).toContain(';Travel: Hut;-300.00;')
  })

  it('never tell the partner about a hidden row', async () => {
    const { travel, hotel } = await trip()
    await home.lea.send('post', '/transactions/visibility', { ids: [(await find('Alpenblick')).id], visibility: 'HIDDEN' })
    const his = (await home.marco.get(`/transactions?category=${travel}`)).body
    expect([his.count, his.total]).toEqual([2, -25000])
    expect(his.parts.map((p: any) => p.categoryId)).not.toContain(hotel.id)
  })

  it('are what a rule remembers', async () => {
    const { hotel } = await trip()
    await sort((await find('Alpenblick')).id, hotel.id, 'always')
    await home.importCsv(home.lea, 'lea', [row('2026-11-20', -31000, 'ALPENBLICK')])
    expect((await rowsOf(`?category=${hotel.id}`)).count).toBe(2)
  })
})

describe('a hidden category', () => {
  const hide = async (id: string, hidden = true) => home.lea.send('put', `/categories/${id}/hidden`, { hidden })

  it('keeps its rows, but gets no new ones', async () => {
    const groceries = await home.categoryId('groceries')
    await home.importCsv(home.lea, 'lea', [row('2026-11-03', -4000, 'MIGROS AARAU')])
    expect((await hide(groceries)).status).toBe(204)
    await home.importCsv(home.lea, 'lea', [row('2026-11-04', -5000, 'MIGROS AARAU')])
    expect((await month()).totals).toMatchObject({ flexible: 4000, unsorted: 5000 })
    const [group] = (await home.lea.get('/review')).body.groups
    expect(group.likely).not.toContain(groceries)
    await hide(groceries, false)
    await home.importCsv(home.lea, 'lea', [row('2026-11-05', -6000, 'MIGROS AARAU')])
    expect((await month()).totals).toMatchObject({ flexible: 10000 })
  })

  it('takes its rules and its subcategories along', async () => {
    const travel = await home.categoryId('travel')
    const hotel = (await add({ name: 'Hut', parentId: travel })).body.id
    await home.importCsv(home.lea, 'lea', [row('2026-11-03', -30000, 'ALPENBLICK')])
    await sort((await find('Alpenblick')).id, hotel, 'always')
    await hide(travel)
    await home.importCsv(home.lea, 'lea', [row('2026-11-20', -31000, 'ALPENBLICK')])
    expect((await month()).totals).toMatchObject({ flexible: 30000, unsorted: 31000 })
  })

  it('is never income or invested, because the totals need them', async () => {
    for (const key of ['income', 'invested'] as const) expect((await hide(await home.categoryId(key))).status).toBe(400)
  })
})

describe('money that is invested', () => {
  const plan = [9, 10, 11].map((m) => row(`2026-${String(m).padStart(2, '0')}-02`, -50000, 'SWISSQUOTE BANK'))

  it('is neither spent nor earned, but part of what is kept', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-25', 500000, 'LOHN'), row('2026-11-03', -4000, 'MIGROS AARAU'), ...plan, row('2026-11-28', 20000, 'SWISSQUOTE BANK')])
    const { totals, breakdown, history } = await month()
    expect(totals).toMatchObject({ income: 500000, flexible: 4000, fixed: 0, unsorted: 0, invested: 30000, kept: 496000 })
    expect(breakdown).toHaveLength(1)
    expect(history.map((m: any) => m.kept)).toEqual([0, 0, 496000])
  })

  it('is no bill, no spending in What if, and nothing to save on', async () => {
    await home.importCsv(home.lea, 'lea', [...plan, row('2026-11-03', -4000, 'MIGROS AARAU')])
    expect((await home.lea.get('/bills')).body.series).toEqual([])
    const { base } = (await home.lea.get('/simulator')).body
    const invested = await home.categoryId('invested')
    expect(base.months.every((m: any) => !(invested in m.categories))).toBe(true)
    const experiment = { title: 'x', categoryId: invested, watchedCategoryIds: [], suggestionKey: null }
    expect((await home.lea.send('post', '/savings/experiments', experiment)).status).toBe(404)
  })

  it('is remembered for a broker the app does not know, also for a sale', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -50000, 'KLEINE PRIVATBANK')])
    await sort((await find('Kleine Privatbank')).id, await home.categoryId('invested'), 'always')
    await home.importCsv(home.lea, 'lea', [row('2026-11-20', 10000, 'KLEINE PRIVATBANK')])
    expect((await month()).totals).toMatchObject({ invested: 40000, income: 0, kept: 0 })
  })

  it('is not asked about when two purchases are the same', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -50000, 'SWISSQUOTE BANK'), row('2026-11-03', -50000, 'SWISSQUOTE BANK')])
    expect((await month()).doubles).toEqual([])
  })

  it('is still a transfer when the other account is here', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -50000, 'SWISSQUOTE BANK')])
    await home.importCamt([row('2026-11-03', 50000, 'LEA BRUNNER', 'X1')])
    expect((await rowsOf()).rows.map((r: any) => r.type)).toEqual(['transfer', 'transfer'])
  })
})
