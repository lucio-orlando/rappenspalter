import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CategoryDto, ChangedDto, ParsedRow } from '@rappen/core'
import { SortAgain } from '../src/ledger/sort-again.js'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

/** Rows from before the app knew this many shops: the text is known today, the category is from then. */
let world: World
let home: EmptyHousehold
let lea: Person, marco: Person
let ids: Map<string, string>
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => {
  home = await emptyHousehold(world)
  ;({ lea, marco } = home)
  ids = new Map((await lea.get('/categories')).body.map((c: CategoryDto) => [c.key, c.id]))
})

const NOTHING = { rows: 0, unsorted: 0, moves: [], changesBetween: false, leaves: [] }
const day = (i: number) => `2026-11-${String((i % 28) + 1).padStart(2, '0')}`
type Old = [text: string, was: string | null]
/** Imports the rows and puts them back to where the old list had them. */
async function before(rows: Old[], account = 'joint', who = lea) {
  await home.importCsv(who, account, rows.map(([text], i): ParsedRow => row(day(i), -1000 - i, text)))
  for (const [text, was] of rows) await putInto(text, was)
}
const putInto = (text: string, key: string | null, source: 'SHOP' | 'MANUAL' | 'RULE' = 'SHOP') =>
  world.prisma.split.updateMany({ where: { transaction: { rawText: { contains: text } } }, data: { categoryId: key && ids.get(key)!, source: key ? source : 'NONE', ruleId: null } })
const summary = async (who: Person = lea) => (await who.get('/transactions/sort-again')).body
const sort = async (who: Person = lea) => (await who.send('post', '/transactions/sort-again')).body
const undo = (body: object, who: Person = lea) => who.send('post', '/transactions/undo', body)
const allSplits = () => world.prisma.split.findMany({ orderBy: { id: 'asc' } })
const keyOf = (id: string | null) => [...ids].find(([, own]) => own === id)?.[0] ?? null
/** Text, category and source of every row. */
const state = async () =>
  Object.fromEntries((await world.prisma.transaction.findMany({ select: { rawText: true, splits: { orderBy: { position: 'asc' } } } }))
    .map((r) => [r.rawText, r.splits.map((s) => `${keyOf(s.categoryId)} ${s.source}`).join(', ')]))
const rowId = async (text: string) => (await world.prisma.transaction.findFirstOrThrow({ where: { rawText: { contains: text } } })).id

describe('sorting again', () => {
  it('moves what is unsorted or was put there by the old list, says where to first, and is done after once', async () => {
    await before([
      ['SHELL SEON', 'transport'], ['MIGROSTANKSTELLE SUHR', 'transport'], ['MIGROS M AARAU', 'groceries'], ['STARBUCKS BERN', null],
      // Nothing better is known about these.
      ['WERKHOF THALHEIM', null], ['LABOR BASEL', null], ['TIBITS AARAU', 'restaurants.restaurant'],
    ])
    const untouched = await allSplits()
    const found = await summary()
    expect(found).toEqual({
      rows: 4, unsorted: 1, changesBetween: false, leaves: [],
      moves: [{ categoryId: ids.get('car.fuel'), rows: 2 }, { categoryId: ids.get('groceries.supermarket'), rows: 1 }, { categoryId: ids.get('restaurants.coffee'), rows: 1 }],
    })
    expect(await allSplits()).toEqual(untouched)

    expect(await sort()).toMatchObject({ changed: 4 })
    expect(await state()).toEqual({
      'SHELL SEON': 'car.fuel SHOP', 'MIGROSTANKSTELLE SUHR': 'car.fuel SHOP', 'MIGROS M AARAU': 'groceries.supermarket SHOP', 'STARBUCKS BERN': 'restaurants.coffee SHOP',
      'WERKHOF THALHEIM': 'null NONE', 'LABOR BASEL': 'null NONE', 'TIBITS AARAU': 'restaurants.restaurant SHOP',
    })
    expect(await summary()).toEqual(NOTHING)
    const again = await sort()
    expect(again.changed).toBe(0)
    expect((await undo(again.undo)).status).toBe(204)
  })

  it('never touches what somebody chose, taught or split, nor transfers and card bills, but a fee for the card', async () => {
    await before([['SHELL SEON', null], ['COOP AARAU', null], ['STARBUCKS BERN', null], ['LIDL SUHR', null], ['ALDI SUHR', null], ['DENNER SEON', null], ['VISECA PAYMENT SERVICES', null], ['TOPCARD SERVICE AG', null], ['VISECA KREDITKARTE JAHRESBEITRAG', null], ['OTTO\'S SUHR', null]])
    await putInto('SHELL SEON', 'transport', 'MANUAL')
    await putInto('COOP AARAU', 'gifts', 'RULE')
    // Taught, but this row was missed.
    const { merchantId } = await world.prisma.transaction.findFirstOrThrow({ where: { rawText: 'STARBUCKS BERN' } })
    const people = await world.prisma.user.findMany({ orderBy: { name: 'asc' } })
    await world.prisma.rule.create({ data: { householdId: home.householdId, userId: people[1]!.id, merchantId: merchantId!, categoryId: ids.get('gifts')! } })
    const split = await lea.send('put', `/transactions/${await rowId('LIDL SUHR')}/splits`, [{ amount: -500, categoryId: ids.get('gifts') }, { amount: -503, categoryId: ids.get('household') }])
    expect(split.status).toBe(200)
    await lea.send('post', '/transactions/transfer', { ids: [await rowId('ALDI SUHR')] })
    // Two parts that the app itself sorted do not exist today. If they ever do, they stay.
    const denner = await rowId('DENNER SEON')
    await world.prisma.$transaction([
      world.prisma.split.updateMany({ where: { transactionId: denner }, data: { amount: -500 } }),
      world.prisma.split.create({ data: { transactionId: denner, amount: -505, position: 1 } }),
    ])
    // From before the app knew that these pay the bill of a card.
    await world.prisma.transaction.updateMany({ data: { isCardBill: false } })
    const untouched = await allSplits()
    expect(await summary()).toMatchObject({ rows: 2, unsorted: 2, moves: [{ categoryId: ids.get('shopping.department-store'), rows: 1 }, { categoryId: ids.get('fees.card'), rows: 1 }] })
    expect(await sort()).toMatchObject({ changed: 2 })
    const changed = (await allSplits()).filter((s, i) => JSON.stringify(s) !== JSON.stringify(untouched[i]))
    expect(changed).toHaveLength(2)
  })

  it('leaves a payment that came in on the card, and rows that Review asks about as a transfer', async () => {
    await home.importCsv(lea, 'visa', [row('2026-11-02', -900, 'WERKHOF THALHEIM'), row('2026-11-03', -800, 'WERKHOF THALHEIM'), row('2026-11-06', 11000, 'PAYMENT RECEIVED COOP AARAU')])
    await world.prisma.transaction.updateMany({ data: { kind: 'NORMAL' } })
    await home.importCsv(marco, 'marco', [row('2026-11-11', -20000, 'VIAC VORSORGE 3A')])
    await putInto('VIAC', null)
    await home.importCamt([row('2026-11-11', 20000, 'FERIEN'), row('2026-11-13', 20000, 'FERIEN')])
    expect(await summary()).toEqual(NOTHING)
    expect((await sort()).changed).toBe(0)
  })

  it('goes from a category to its part and never back, also when the part is hidden', async () => {
    await before([['AMAVITA AARAU', 'health.dentist'], ['MOBILIAR', 'other-insurance.car'], ['SHELL SEON', 'car.fuel'], ['MIGROS M AARAU', 'groceries'], ['STARBUCKS BERN', 'transport']])
    await world.prisma.category.updateMany({ where: { key: { in: ['car.fuel', 'groceries.supermarket', 'restaurants.coffee'] } }, data: { hidden: true } })
    // Another category altogether is worth it, even where its part is hidden.
    expect(await summary()).toMatchObject({ rows: 1, unsorted: 0, moves: [{ categoryId: ids.get('restaurants'), rows: 1 }] })
    await world.prisma.category.updateMany({ where: { key: 'restaurants' }, data: { hidden: true } })
    expect(await summary()).toEqual(NOTHING)
  })

  it('names the largest first', async () => {
    await before([['SHELL SEON', null], ...Array.from({ length: 3 }, (_, i): Old => [`COOP AARAU ${i}`, null]), ['STARBUCKS A', null], ['STARBUCKS B', null]])
    expect((await summary()).moves.map((m: { categoryId: string; rows: number }) => [keyOf(m.categoryId), m.rows])).toEqual([['groceries.supermarket', 3], ['restaurants.coffee', 2], ['car.fuel', 1]])
  })
})

describe('the two of them', () => {
  it('each has a number of their own, and the hidden rows of the other are neither counted nor moved', async () => {
    await before([['SHELL SEON', null]])
    await before([['STARBUCKS BERN', null]], 'lea')
    await before([['COOP AARAU', null], ['STEAM GAMES', null], ['AMAVITA SUHR', 'health']], 'marco', marco)
    const seen = await summary()
    await marco.send('post', '/transactions/visibility', { ids: [await rowId('STEAM GAMES')], visibility: 'HIDDEN' })
    await marco.send('post', '/transactions/visibility', { ids: [await rowId('AMAVITA SUHR')], visibility: 'TOTAL_ONLY' })
    expect(seen.rows).toBe(5)
    const hers = await summary()
    expect(hers).toMatchObject({ rows: 3, unsorted: 3 })
    expect(await summary(marco)).toMatchObject({ rows: 5, unsorted: 4 })

    // Exactly what it would be without them.
    const { undo: back } = await sort()
    expect(await state()).toMatchObject({ 'STEAM GAMES': 'null NONE', 'AMAVITA SUHR': 'health SHOP', 'COOP AARAU': 'groceries.supermarket SHOP' })
    expect(await summary()).toEqual(NOTHING)
    expect(await summary(marco)).toMatchObject({ rows: 2, unsorted: 1 })
    expect((await sort(marco)).changed).toBe(2)
    expect(await summary(marco)).toEqual(NOTHING)

    await undo(back)
    await world.prisma.transaction.deleteMany({ where: { visibility: { not: 'SHARED' } } })
    expect(await summary()).toEqual(hers)
  })

  it('a rule that leads to a hidden category does nothing, as for new rows', async () => {
    await before([['MIGROS M AARAU', 'groceries']])
    const { merchantId } = await world.prisma.transaction.findFirstOrThrow({ where: { rawText: { contains: 'MIGROS M' } } })
    const { id: userId } = await world.prisma.user.findFirstOrThrow({ where: { householdId: home.householdId } })
    await world.prisma.rule.create({ data: { householdId: home.householdId, userId, merchantId: merchantId!, categoryId: ids.get('gifts')! } })
    expect(await summary()).toEqual(NOTHING)
    await lea.send('put', `/categories/${ids.get('gifts')}/hidden`, { hidden: true })
    expect(await summary()).toMatchObject({ rows: 1, moves: [{ categoryId: ids.get('groceries.supermarket'), rows: 1 }] })
  })

  it('a private rule says nothing about shared rows: both get the same number, and what one has sorted is done for the other', async () => {
    const teach = async (text: string, name: string) => {
      const { merchantId } = await world.prisma.transaction.findFirstOrThrow({ where: { rawText: text } })
      const { id: userId } = await world.prisma.user.findFirstOrThrow({ where: { name } })
      await world.prisma.rule.create({ data: { householdId: home.householdId, userId, merchantId: merchantId!, categoryId: ids.get('gifts')!, isPrivate: true } })
    }
    await before([['STARBUCKS BERN', null], ['SHELL SEON', 'transport']])
    await before([['COOP AARAU', null]], 'marco', marco)
    for (const text of ['STARBUCKS BERN', 'COOP AARAU']) await teach(text, 'marco')
    const his = await summary(marco)
    expect(his.rows).toBe(3)
    expect(await summary()).toEqual(his)
    expect((await sort(marco)).changed).toBe(3)
    expect(await summary()).toEqual(NOTHING)
  })

  it('a private rule still keeps the private rows of the one who made it', async () => {
    await before([['STARBUCKS BERN', null]], 'marco', marco)
    await marco.send('post', '/transactions/visibility', { ids: [await rowId('STARBUCKS BERN')], visibility: 'HIDDEN' })
    expect((await summary(marco)).rows).toBe(1)
    const { merchantId } = await world.prisma.transaction.findFirstOrThrow()
    const { id: userId } = await world.prisma.user.findFirstOrThrow({ where: { name: 'marco' } })
    await world.prisma.rule.create({ data: { householdId: home.householdId, userId, merchantId: merchantId!, categoryId: ids.get('gifts')!, isPrivate: true } })
    expect(await summary(marco)).toEqual(NOTHING)
  })
})

describe('two at once', () => {
  /** Both have looked before either of them writes, in an order of their own. */
  async function together(whos: string[]) {
    const service = world.app.get(SortAgain) as unknown as { look: (viewer: object) => Promise<{ moves: { ids: string[] }[] }>; sort: (viewer: object) => Promise<ChangedDto> }
    const { look } = service
    const viewers = await Promise.all(whos.map(async (name) => ({ userId: (await world.prisma.user.findFirstOrThrow({ where: { name } })).id, householdId: home.householdId, language: 'en' })))
    const plans = await Promise.all(viewers.map((viewer) => look.call(service, viewer)))
    plans[1]!.moves.reverse().forEach((m) => m.ids.reverse())
    let i = 0
    service.look = async () => plans[i++]!
    try {
      return await Promise.all(viewers.map((viewer) => service.sort(viewer)))
    } finally {
      service.look = look
    }
  }

  it('neither fails, and each has moved, counted and can take back only their own', async () => {
    const texts: Old[] = [['SHELL SEON', null], ['STARBUCKS BERN', null]]
    await home.importCsv(lea, 'joint', Array.from({ length: 1000 }, (_, i) => row(day(i), -1000 - i, texts[i % 2]![0])))
    for (const [text, was] of texts) await putInto(text, was)
    for (let round = 0; round < 5; round++) {
      const done = await together(['lea', 'marco'])
      expect(done.map((d) => d.changed).sort((a, b) => a - b)).toEqual([0, 1000])
      expect(await state()).toEqual({ 'SHELL SEON': 'car.fuel SHOP', 'STARBUCKS BERN': 'restaurants.coffee SHOP' })
      for (const { changed, undo: back } of done.sort((a, b) => a.changed - b.changed)) {
        expect((back.kind === 'moves' ? back.moves : []).flatMap((m) => m.ids)).toHaveLength(changed)
        expect((await undo(back)).status).toBe(204)
        // Whoever came second takes nothing back.
        expect((await summary()).rows).toBe(changed)
      }
    }
  }, 60_000)
})

describe('between the two', () => {
  const share = (more: object = {}) => lea.send('put', '/shared-costs/rule', { way: 'half', from: '2026-01-01', eachOwn: [ids.get('car')], ...more })
  const changes = async (who: Person = lea) => (await summary(who)).changesBetween

  it('says so when a category that everybody pays alone is entered or left', async () => {
    await before([['SHELL SEON', null]], 'lea')
    expect(await changes()).toBe(false)
    await share()
    expect([await changes(), await changes(marco)]).toEqual([true, true])
    const { balance } = (await lea.get('/shared-costs')).body
    await sort()
    expect((await lea.get('/shared-costs')).body.balance).not.toBe(balance)

    await putInto('SHELL SEON', 'transport')
    await share({ eachOwn: [ids.get('transport')] })
    expect(await changes()).toBe(true)
    // Both alone, both shared, or from before they shared.
    await share({ eachOwn: [ids.get('transport'), ids.get('car')] })
    expect(await changes()).toBe(false)
    await share({ eachOwn: [] })
    expect(await changes()).toBe(false)
    await lea.send('delete', '/shared-costs/rule')
    await share({ from: '2026-12-01' })
    expect(await summary()).toMatchObject({ rows: 1, changesBetween: false })
  })

  it('not for the joint account, a row that says who it was for, or a private one, whose owner learns nothing new', async () => {
    await share()
    await before([['SHELL SEON', null]])
    expect(await summary()).toMatchObject({ rows: 1, changesBetween: false })
    await before([['MIGROSTANKSTELLE SUHR', null]], 'marco', marco)
    expect([await changes(), await changes(marco)]).toEqual([true, true])
    const his = [await rowId('MIGROSTANKSTELLE SUHR')]
    for (const paidFor of ['partner', 'both', 'owner']) {
      expect((await marco.send('post', '/transactions/paid-for', { ids: his, paidFor })).status).toBe(204)
      expect(await changes(marco)).toBe(false)
    }
    await marco.send('post', '/transactions/paid-for', { ids: his, paidFor: null })
    expect(await changes(marco)).toBe(true)
    for (const visibility of ['HIDDEN', 'TOTAL_ONLY']) {
      await marco.send('post', '/transactions/visibility', { ids: his, visibility })
      expect(await summary()).toMatchObject({ rows: 1, changesBetween: false })
      expect(await summary(marco)).toMatchObject({ rows: 2, changesBetween: false })
    }
  })
})

describe('Undo', () => {
  it('puts every row back exactly, also twelve hundred of them', async () => {
    const texts: Old[] = [['SHELL SEON', 'transport'], ['MIGROS M AARAU', 'groceries'], ['STARBUCKS BERN', null]]
    await home.importCsv(lea, 'joint', Array.from({ length: 1200 }, (_, i) => row(day(i), -1000 - i, texts[i % 3]![0])))
    for (const [text, was] of texts) await putInto(text, was)
    const [was, sums] = [await allSplits(), (await lea.get('/overview/2026-11')).body]
    const done = await sort()
    expect(done.changed).toBe(1200)
    expect(await allSplits()).not.toEqual(was)
    expect((await undo(done.undo)).status).toBe(204)
    expect(await allSplits()).toEqual(was)
    expect((await lea.get('/overview/2026-11')).body).toEqual(sums)
  })

  it('leaves rows that somebody changed in between', async () => {
    await before([['SHELL SEON', 'transport'], ['MIGROS M AARAU', 'groceries'], ['LIDL SUHR', null], ['ALDI SUHR', null]])
    await before([['STARBUCKS BERN', null], ['COOP AARAU', null]], 'marco', marco)
    const { undo: back } = await sort()
    await lea.send('post', '/transactions/category', { ids: [await rowId('SHELL SEON')], categoryId: ids.get('car.fuel'), scope: 'one' })
    await lea.send('put', `/transactions/${await rowId('LIDL SUHR')}/splits`, [{ amount: -1002, categoryId: ids.get('gifts') }])
    await marco.send('post', '/transactions/visibility', { ids: [await rowId('STARBUCKS BERN')], visibility: 'HIDDEN' })
    await lea.send('post', '/transactions/transfer', { ids: [await rowId('ALDI SUHR')] })
    await world.prisma.transaction.deleteMany({ where: { rawText: 'COOP AARAU' } })
    expect((await undo(back)).status).toBe(204)
    expect(await state()).toEqual({
      'SHELL SEON': 'car.fuel MANUAL', 'LIDL SUHR': 'gifts MANUAL', 'STARBUCKS BERN': 'restaurants.coffee SHOP', 'ALDI SUHR': 'groceries.supermarket SHOP', 'MIGROS M AARAU': 'groceries SHOP',
    })
  })

  it('does not wait for rows it will not move', async () => {
    await before([['SHELL SEON', null], ['STARBUCKS BERN', null]], 'marco', marco)
    const { undo: back } = await sort()
    const secret = await rowId('STARBUCKS BERN')
    await marco.send('post', '/transactions/visibility', { ids: [secret], visibility: 'HIDDEN' })
    await world.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`select id from "Transaction" where id = ${secret} for update`
      expect((await undo(back)).status).toBe(204)
    })
    expect(await state()).toMatchObject({ 'SHELL SEON': 'null NONE', 'STARBUCKS BERN': 'restaurants.coffee SHOP' })
  })

  it('takes nothing but such moves', async () => {
    await before([['SHELL SEON', null]])
    const { undo: back } = await sort()
    const [move] = back.moves
    const with_ = (change: object) => undo({ ...back, moves: [{ ...move, ...change }] })
    expect((await with_({ source: 'MANUAL' })).status).toBe(400)
    expect((await with_({ ids: [] })).status).toBe(400)
    // Pairs that do not exist: unsorted is without a category, and sorted has one.
    expect((await with_({ from: ids.get('transport'), source: 'NONE' })).status).toBe(400)
    expect((await with_({ from: null, source: 'SHOP' })).status).toBe(400)
    // Nothing to put back.
    const ruleId = '3b241101-e2bb-4255-8caf-4136c566a962'
    for (const body of [{ kind: 'rows', ruleId, rows: [] }, { kind: 'rows', ruleId: null, rows: [] }, { kind: 'rows', ruleId, moves: [] }, { moves: [] }]) expect((await undo(body)).status).toBe(400)
    // A category of nobody here.
    expect((await with_({ from: '3b241101-e2bb-4255-8caf-4136c566a962', source: 'SHOP' })).status).toBe(404)
    expect(await state()).toEqual({ 'SHELL SEON': 'car.fuel SHOP' })
  })
})

it('changes finished months as any other choice of a category, and totals only between main categories', async () => {
  await before([['MIGROS M AARAU', 'groceries'], ['SHELL SEON', 'transport']])
  await world.prisma.category.updateMany({ where: { key: { in: ['groceries', 'transport', 'car'] } }, data: { limit: 500 } })
  for (const { id: userId } of await world.prisma.user.findMany()) await world.prisma.checkIn.create({ data: { householdId: home.householdId, userId, month: '2026-11', seed: 1, ratedAt: new Date() } })
  await world.prisma.experiment.create({ data: { householdId: home.householdId, title: 'Less', categoryId: ids.get('groceries')!, status: 'RUNNING', startMonth: '2026-11', watchedCategoryIds: [ids.get('transport')!], decidedOn: '2026-11-01' } })
  const [month, savings] = [(await lea.get('/overview/2026-11')).body, (await lea.get('/savings')).body]
  expect(month.closed).toBe(true)
  const { undo: back } = await sort()
  const after = (await lea.get('/overview/2026-11')).body
  expect(after.totals).toEqual(month.totals)
  expect((await lea.get('/savings')).status).toBe(200)
  expect(await state()).toEqual({ 'MIGROS M AARAU': 'groceries.supermarket SHOP', 'SHELL SEON': 'car.fuel SHOP' })
  await undo(back)
  expect((await lea.get('/overview/2026-11')).body).toEqual(month)
  expect((await lea.get('/savings')).body).toEqual(savings)
})
