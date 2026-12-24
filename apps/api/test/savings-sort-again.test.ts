import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ParsedRow } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

/** An experiment on Transport from before the app knew petrol stations: fuel that is imported now goes to Car. */
let world: World
let home: EmptyHousehold
let lea: Person, marco: Person
let ids: Record<'transport' | 'car' | 'groceries' | 'leisure', string>
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => {
  home = await emptyHousehold(world)
  ;({ lea, marco } = home)
  ids = { transport: await home.categoryId('transport'), car: await home.categoryId('car'), groceries: await home.categoryId('groceries'), leisure: await home.categoryId('leisure') }
})

const BEFORE = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08']
const RUN = ['2026-09', '2026-10', '2026-11']
const rows = (months: string[], fuel: number) =>
  months.flatMap((m): ParsedRow[] => [row(`${m}-05`, -fuel, 'MIGROL TANKSTELLE BUCHS'), row(`${m}-09`, -2000, 'SBB MOBILE BERN'), row(`${m}-28`, -1000, 'MIGROS AARAU')])
/** Where the old list had them. */
const putInto = (text: string, categoryId: string) => world.prisma.split.updateMany({ where: { transaction: { rawText: { contains: text } } }, data: { categoryId, source: 'SHOP' } })
const experiment = (categoryId = ids.transport, more: object = {}) =>
  world.prisma.experiment.create({ data: { householdId: home.householdId, title: 'Less', categoryId, status: 'RUNNING', startMonth: '2026-09', watchedCategoryIds: [], decidedOn: '2026-09-01', ...more } })
const savings = async (who = lea) => (await who.get('/savings')).body
const result = async (who = lea) => (await savings(who)).experiments[0].result
const year = async (who = lea) => { const { proven, sortFirst } = (await who.get('/years/2026')).body; return { proven, sortFirst } }
const sort = () => lea.send('post', '/transactions/sort-again')

/** The same spending all the time, but the rows of before are still in Transport. */
async function nothingSaved() {
  await home.importCsv(lea, 'lea', rows(BEFORE, 30000))
  await putInto('MIGROL', ids.transport)
  await experiment()
  await home.importCsv(lea, 'lea', rows(RUN, 30000))
}

describe('an experiment while rows wait to be sorted again', () => {
  it('has no verdict and no amount, for both and in the year, until they are sorted', async () => {
    await nothingSaved()
    for (const who of [lea, marco]) {
      expect(await savings(who)).toMatchObject({ measured: 0, experiments: [{ result: { outcome: 'sort-first', baseline: null, gross: 0, shifted: 0, net: 0, monthsDone: 3 } }] })
      expect(await year(who)).toEqual({ proven: 0, sortFirst: true })
    }
    await sort()
    expect(await result()).toMatchObject({ outcome: 'not-proven', net: 0 })
    expect(await year()).toEqual({ proven: 0, sortFirst: false })
  })

  it('also when they would come into it, or into a category it watches', async () => {
    await home.importCsv(lea, 'lea', [...rows(BEFORE, 30000), ...rows(RUN, 10000)])
    const mine = await experiment(ids.car)
    expect(await result()).toMatchObject({ outcome: 'proven', net: 60000 })
    await world.prisma.split.updateMany({ where: { transaction: { rawText: { contains: 'MIGROL' }, date: '2026-10-05' } }, data: { categoryId: null, source: 'NONE' } })
    expect((await result()).outcome).toBe('sort-first')
    await world.prisma.experiment.update({ where: { id: mine.id }, data: { categoryId: ids.groceries, watchedCategoryIds: [ids.car] } })
    expect((await result()).outcome).toBe('sort-first')
  })

  it('without an amount while it runs, and it is still one that runs', async () => {
    await nothingSaved()
    await world.prisma.experiment.updateMany({ data: { startMonth: '2026-10' } })
    expect(await result()).toMatchObject({ outcome: 'sort-first', monthsDone: 2, net: 0 })
    // The year only has a word for finished ones.
    expect((await year()).sortFirst).toBe(false)
    const again = { title: 'Again', categoryId: ids.transport, watchedCategoryIds: [], suggestionKey: null }
    expect((await lea.send('post', '/savings/experiments', again)).body).toEqual({ code: 'already-running' })
  })

  it('but not for rows in other months, in one that is left out, in other categories or within the category', async () => {
    await home.importCsv(lea, 'lea', [...rows(['2026-01', ...BEFORE], 30000), ...rows(RUN, 10000)])
    const { id } = await experiment(ids.car)
    const proven = await result()
    expect(proven.outcome).toBe('proven')
    const wait = (date: string, categoryId: string | null) => world.prisma.split.updateMany({ where: { transaction: { rawText: { contains: 'MIGROL' }, date } }, data: { categoryId, source: categoryId ? 'SHOP' : 'NONE' } })
    await wait('2026-01-05', null)
    await world.prisma.split.updateMany({ where: { transaction: { rawText: 'MIGROS AARAU' } }, data: { categoryId: ids.leisure, source: 'SHOP' } })
    for (const month of ['04', '09']) await wait(`2026-${month}-05`, ids.car)
    expect((await lea.get('/transactions/sort-again')).body.rows).toBe(13)
    expect(await result()).toEqual(proven)
    await wait('2026-10-05', null)
    expect((await result()).outcome).toBe('sort-first')
    await lea.send('post', `/savings/experiments/${id}/exclude`, { month: '2026-10', excluded: true })
    expect((await result()).outcome).toBe('running')
  })

  it('and never because of a hidden row, which would tell of it', async () => {
    await home.importCsv(lea, 'lea', [...rows(BEFORE, 30000), ...rows(RUN, 10000)])
    await experiment(ids.car)
    await home.importCsv(marco, 'marco', [row('2026-10-20', -8000, 'SHELL SEON')])
    await world.prisma.split.updateMany({ where: { transaction: { rawText: 'SHELL SEON' } }, data: { categoryId: null, source: 'NONE' } })
    expect([(await result()).outcome, (await result(marco)).outcome]).toEqual(['sort-first', 'sort-first'])
    const { id } = await world.prisma.transaction.findFirstOrThrow({ where: { rawText: 'SHELL SEON' } })
    await marco.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' })
    expect((await marco.get('/transactions/sort-again')).body.rows).toBe(1)
    expect([(await result()).outcome, (await result(marco)).outcome]).toEqual(['proven', 'proven'])
  })
})

describe('the window for sorting again', () => {
  const leaves = async (who = lea) => (await who.get('/transactions/sort-again')).body.leaves
  it('names the categories with a running experiment or a limit that rows would leave', async () => {
    await nothingSaved()
    // Over: its months are finished.
    expect(await leaves()).toEqual([])
    await world.prisma.experiment.updateMany({ data: { startMonth: '2026-10' } })
    expect([await leaves(), await leaves(marco)]).toEqual([[ids.transport], [ids.transport]])
    await world.prisma.experiment.updateMany({ data: { status: 'STOPPED' } })
    expect(await leaves()).toEqual([])
    await lea.send('put', '/categories/limits', [{ id: ids.transport, amount: 40000 }])
    expect(await leaves()).toEqual([ids.transport])
    await world.prisma.category.update({ where: { id: ids.transport }, data: { hidden: true } })
    expect(await leaves()).toEqual([])
  })
  it('not where rows only come in or stay in the category, nor for a private row, which counts in neither', async () => {
    await nothingSaved()
    await lea.send('put', '/categories/limits', [{ id: ids.car, amount: 40000 }])
    await putInto('MIGROS AARAU', ids.groceries)
    await lea.send('put', '/categories/limits', [{ id: ids.groceries, amount: 40000 }])
    expect(await leaves()).toEqual([])
    await lea.send('put', '/categories/limits', [{ id: ids.transport, amount: 40000 }])
    const fuel = await world.prisma.transaction.findMany({ where: { rawText: { contains: 'MIGROL' } } })
    await lea.send('post', '/transactions/visibility', { ids: fuel.map((r) => r.id), visibility: 'HIDDEN' })
    expect(await leaves()).toEqual([])
  })
})
