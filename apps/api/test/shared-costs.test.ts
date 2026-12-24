import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { SharedCostsDto } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

// The app of the tests lives in December 2026.
const costs = async (who: Person = home.lea) => (await who.get('/shared-costs')).body as SharedCostsDto
const rule = (more: object = {}, who: Person = home.lea) => who.send('put', '/shared-costs/rule', { way: 'half', from: '2026-01-01', eachOwn: [], ...more })
const settle = (amount: number, more: object = {}, who: Person = home.marco) => who.send('post', '/shared-costs/settled', { amount, byMe: true, date: '2026-12-01', ...more })
const rowOf = async (amount: number, who: Person = home.lea) => (await who.get('/transactions')).body.rows.find((r: any) => r.amount === amount)
const idOf = async (amount: number, who: Person = home.lea) => (await rowOf(amount, who)).id as string
const paidFor = async (ids: string[], value: string | null, who: Person = home.lea) => who.send('post', '/transactions/paid-for', { ids, paidFor: value })
const sortAs = async (categoryId: string, amount: number, who: Person = home.lea) =>
  who.send('post', '/transactions/category', { ids: [await idOf(amount, who)], categoryId, scope: 'one' })
const hide = async (amount: number, visibility = 'HIDDEN', who: Person = home.lea) => who.send('post', '/transactions/visibility', { ids: [await idOf(amount, who)], visibility })
const salaries = async (lea: number | null, marco: number | null) => {
  for (const [name, salary, salaryPayments] of [['lea', lea, 13], ['marco', marco, 12]] as const) {
    await world.prisma.user.update({ where: { email: `${name}@example.com` }, data: { salary, salaryPayments } })
  }
}
const spent = async () => {
  await home.importCsv(home.lea, 'lea', [row('2026-05-10', -10_000, 'MIGROS')])
  await home.importCsv(home.marco, 'marco', [row('2026-06-10', -4_000, 'COOP')])
}
const invalid = { status: 400, body: { code: 'invalid' } }
const OFF = { rule: null, since: null, salaryPercent: null, balance: 0, owed: { shared: 0, only: 0 }, months: [], settled: [], eachOwn: [] }

describe('between you', () => {
  it('off until chosen', async () => {
    await spent()
    expect(await costs()).toEqual(OFF)
    expect(await costs(home.marco)).toEqual(OFF)
    expect(await settle(100)).toMatchObject(invalid)
    expect(await paidFor([await idOf(-10_000)], 'partner')).toMatchObject(invalid)
  })

  it('both people see opposite signs of the same balance', async () => {
    await spent()
    await home.importCamt([row('2026-06-02', -90_000, 'VERMIETER')])
    expect((await rule({}, home.marco)).status).toBe(204)
    expect(await costs()).toEqual({
      ...OFF, rule: { way: 'half', from: '2026-01-01', myPercent: 50 }, since: '2026-01-01', balance: 3_000, owed: { shared: 3_000, only: 0 },
      months: [{ month: '2026-05', me: 10_000, partner: 0, joint: 0 }, { month: '2026-06', me: 0, partner: 4_000, joint: 90_000 }],
    })
    expect(await costs(home.marco)).toMatchObject({
      balance: -3_000, months: [{ month: '2026-05', me: 0, partner: 10_000, joint: 0 }, { month: '2026-06', me: 4_000, partner: 0, joint: 90_000 }],
    })
  })

  it('shares by salary, counted over a year, and shows what that would give', async () => {
    await spent()
    await salaries(500_000, 600_000)
    expect((await costs()).salaryPercent).toBe(47)
    expect((await costs(home.marco)).salaryPercent).toBe(53)
    expect((await rule({ way: 'salary' })).status).toBe(204)
    // 474 of 1000 are Lea's: Marco owes 526 of her 10 000, she owes 474 of his 4 000.
    expect(await costs()).toMatchObject({ rule: { way: 'salary', myPercent: 47 }, balance: 3_364 })
    expect(await costs(home.marco)).toMatchObject({ rule: { way: 'salary', myPercent: 53 }, balance: -3_364 })
  })

  it('gives two percents that add up to 100, also when a share ends in half a percent', async () => {
    // 13 times 6 000 and 12 times 3 900: exactly 625 of 1000.
    await salaries(600_000, 390_000)
    expect([(await costs()).salaryPercent! + (await costs(home.marco)).salaryPercent!]).toEqual([100])
    await rule({ way: 'salary' }, home.marco)
    expect((await costs()).rule!.myPercent + (await costs(home.marco)).rule!.myPercent).toBe(100)
  })

  it('by salary without a salary', async () => {
    for (const [lea, marco] of [[null, 600_000], [500_000, null], [500_000, 0]] as const) {
      await salaries(lea, marco)
      expect((await costs()).salaryPercent).toBeNull()
      expect(await rule({ way: 'salary' })).toMatchObject(invalid)
    }
    expect((await costs()).rule).toBeNull()
  })

  it('a raise does not rewrite the past', async () => {
    await spent()
    await salaries(500_000, 600_000)
    await rule({ way: 'salary' })
    const before = (await costs()).balance
    await salaries(900_000, 600_000)
    expect(await costs()).toMatchObject({ balance: before, rule: { myPercent: 47 }, salaryPercent: 62 })
    // From June on the new shares: May stays, Lea now owes 619 of Marco's 4 000.
    await rule({ way: 'salary', from: '2026-06-01' })
    expect(await costs()).toMatchObject({ balance: 5_260 - 2_476, since: '2026-01-01', rule: { from: '2026-06-01', myPercent: 62 } })
    // Choosing from an earlier or the same day replaces what was chosen for later.
    await rule({ from: '2026-01-01' })
    expect(await world.prisma.shareRule.count()).toBe(1)
    expect(await costs()).toMatchObject({ balance: 3_000, rule: { way: 'half' } })
  })

  it('counts nothing before the first day, and refuses a day to come', async () => {
    await spent()
    await rule({ from: '2026-06-01' })
    expect(await costs()).toMatchObject({ balance: -2_000, since: '2026-06-01' })
    for (const bad of [{ from: '2026-12-31' }, { from: '2027-01-01' }, { from: '2026-02-30' }, { way: 'thirds' }]) {
      expect([bad, await rule(bad)]).toMatchObject([bad, invalid])
    }
  })

  it('leaves out the categories each pays for themselves, as one set for all time', async () => {
    await spent()
    const [clothes, groceries] = [await home.categoryId('shopping'), await home.categoryId('groceries')]
    const own = (await home.lea.send('post', '/categories', { name: 'Socks', parentId: clothes })).body.id as string
    await sortAs(own, -10_000)
    await sortAs(groceries, -4_000, home.marco)
    expect((await rule({ eachOwn: [clothes] })).status).toBe(204)
    expect(await costs()).toMatchObject({ eachOwn: [clothes], balance: -2_000, months: [{ month: '2026-06' }] })
    // The row wins over its category.
    await paidFor([await idOf(-10_000)], 'both')
    expect((await costs()).balance).toBe(3_000)
    await rule({ eachOwn: [groceries], from: '2026-12-01' })
    expect(await costs()).toMatchObject({ eachOwn: [groceries], balance: 5_000 })
    // Only main categories, and only your own.
    expect(await rule({ eachOwn: [own] })).toMatchObject(invalid)
    expect((await rule({ eachOwn: ['3b241101-e2bb-4255-8caf-4136c566a962'] })).status).toBe(404)
    expect((await costs()).eachOwn).toEqual([groceries])
  })

  it('keeps what each pays for themselves when a way is chosen without saying', async () => {
    const clothes = await home.categoryId('shopping')
    await rule({ eachOwn: [clothes] })
    expect((await rule({ eachOwn: undefined, from: '2026-12-01' })).status).toBe(204)
    expect((await costs()).eachOwn).toEqual([clothes])
    await rule({ eachOwn: [] })
    expect((await costs()).eachOwn).toEqual([])
  })

  it('changes what each pays for themselves without touching the ways of sharing', async () => {
    await spent()
    const own = (ids: string[], who: Person = home.lea) => who.send('put', '/shared-costs/each-own', { ids })
    const clothes = await home.categoryId('shopping')
    const groceries = await home.categoryId('groceries')
    expect(await own([clothes])).toMatchObject(invalid)
    await salaries(500_000, 600_000)
    await rule({ way: 'salary', from: '2026-01-01' })
    await rule({ from: '2026-06-01' })
    await salaries(900_000, 600_000)
    const rules = await world.prisma.shareRule.findMany({ where: { householdId: home.householdId }, orderBy: { from: 'asc' } })
    expect((await own([groceries, clothes, groceries], home.marco)).status).toBe(204)
    expect((await costs()).eachOwn.sort()).toEqual([clothes, groceries].sort())
    expect((await own([clothes])).status).toBe(204)
    expect((await costs()).eachOwn).toEqual([clothes])
    expect(await world.prisma.shareRule.findMany({ where: { householdId: home.householdId }, orderBy: { from: 'asc' } })).toEqual(rules)

    const part = (await home.lea.send('post', '/categories', { name: 'Socks', parentId: clothes })).body.id as string
    for (const id of [part, await home.categoryId('invested'), await home.categoryId('income')]) {
      expect([await own([id]), await rule({ eachOwn: [id] })]).toMatchObject([invalid, invalid])
    }
    expect((await own(['3b241101-e2bb-4255-8caf-4136c566a962'])).status).toBe(404)
    expect((await costs()).eachOwn).toEqual([clothes])
    expect((await own([])).status).toBe(204)
    expect((await costs()).eachOwn).toEqual([])
  })

  it('stores the same share whoever chooses by salary, and the two percents add up to 100', async () => {
    await spent()
    // 12 times each: 464.5 and 535.5 of 1000, which round apart to 1001.
    for (const [name, salary] of [['lea', 464_500], ['marco', 535_500]] as const) {
      await world.prisma.user.update({ where: { email: `${name}@example.com` }, data: { salary, salaryPayments: 12 } })
    }
    expect((await costs()).salaryPercent! + (await costs(home.marco)).salaryPercent!).toBe(100)
    const leaUser = await world.prisma.user.findUniqueOrThrow({ where: { email: 'lea@example.com' } })
    const chosenBy = async (who: Person) => {
      await rule({ way: 'salary' }, who)
      const stored = await world.prisma.shareRule.findFirstOrThrow({ where: { householdId: home.householdId } })
      const percents = (await costs()).rule!.myPercent + (await costs(home.marco)).rule!.myPercent
      return { leas: stored.userId === leaUser.id ? stored.permille : 1000 - stored.permille, percents, balance: (await costs()).balance }
    }
    const byLea = await chosenBy(home.lea)
    expect(byLea.percents).toBe(100)
    expect(await chosenBy(home.marco)).toEqual(byLea)
  })

  it('lets the first day move earlier while something is settled', async () => {
    await spent()
    await rule({ from: '2026-06-01' })
    await settle(1_000)
    expect((await rule({ from: '2026-01-01' })).status).toBe(204)
    // May now counts as well: 5 000 of Lea's less 2 000 of Marco's, less what he paid back.
    expect(await costs()).toMatchObject({ since: '2026-01-01', balance: 2_000, settled: [{ amount: 1_000 }] })
  })

  it('says who a card bill without details was for', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-05', -11_000, 'VISECA PAYMENT SERVICES')])
    await rule()
    expect((await rowOf(-11_000)).type).toBe('missing-card')
    expect((await costs()).balance).toBe(5_500)
    expect((await paidFor([await idOf(-11_000)], 'partner')).status).toBe(204)
    expect((await costs()).balance).toBe(11_000)
  })

  it('takes off what was settled, until that is removed', async () => {
    await spent()
    await rule()
    const made = await settle(3_000)
    expect(made).toMatchObject({ status: 200, body: { id: expect.any(String) } })
    await settle(1_000, { byMe: true, date: '2026-11-01' }, home.lea)
    expect(await costs()).toMatchObject({
      balance: 1_000,
      settled: [{ id: made.body.id, date: '2026-12-01', amount: 3_000, byMe: false }, { date: '2026-11-01', amount: 1_000, byMe: true }],
    })
    expect(await costs(home.marco)).toMatchObject({ balance: -1_000, settled: [{ byMe: true }, { byMe: false }] })
    // A row imported afterwards, of a day before the settlement, still counts.
    await home.importCsv(home.lea, 'visa', [row('2026-03-01', -2_000, 'MANOR')])
    expect((await costs()).balance).toBe(2_000)
    expect((await home.lea.send('delete', `/shared-costs/settled/${made.body.id}`)).status).toBe(204)
    expect(await costs()).toMatchObject({ balance: 5_000, settled: [{ byMe: true }] })
    expect((await home.lea.send('delete', `/shared-costs/settled/${made.body.id}`)).status).toBe(404)
  })

  it('settles what the person saw: not twice, and not after it changed', async () => {
    await spent()
    await rule()
    const refused = { status: 409, body: { code: 'balance-changed' } }
    // Two at once, as when both people note the same payment.
    const both = await Promise.all([settle(3_000, { balance: -3_000 }), settle(3_000, { byMe: false, balance: 3_000 }, home.lea)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect(both.find((r) => r.status !== 200)).toMatchObject(refused)
    expect(await costs()).toMatchObject({ balance: 0, settled: [{ amount: 3_000 }] })
    await home.importCsv(home.lea, 'visa', [row('2026-03-01', -2_000, 'MANOR')])
    expect(await settle(500, { balance: 0 })).toMatchObject(refused)
    expect((await settle(500, { balance: -1_000 })).status).toBe(200)
    expect((await costs()).balance).toBe(500)
  })

  it('takes the first choice back only while nothing else was entered', async () => {
    await spent()
    const [clothes, gifts] = [await home.categoryId('shopping'), await home.categoryId('gifts')]
    const first = { way: 'half', from: '2026-01-01', eachOwn: [clothes, gifts] }
    const undo = (who: Person = home.lea) => who.send('post', '/shared-costs/rule/undo', first)
    const refused = { status: 409, body: { code: 'too-late-to-undo' } }
    const meanwhile: [string, () => Promise<unknown>][] = [
      ['settled', () => settle(1_000)],
      ['another way', () => rule({ from: '2026-12-01', eachOwn: undefined }, home.marco)],
      ['another first day', () => rule({ from: '2025-12-01', eachOwn: undefined }, home.marco)],
      ['the same way, chosen by the other', () => rule(first, home.marco)],
      ['what each pays alone', () => home.marco.send('put', '/shared-costs/each-own', { ids: [clothes] })],
    ]
    for (const [name, enter] of meanwhile) {
      await rule(first)
      await enter()
      const before = await costs()
      expect([name, await undo()]).toMatchObject([name, refused])
      expect([name, await costs()]).toEqual([name, before])
      await home.lea.send('delete', '/shared-costs/rule')
    }
    expect(await undo()).toMatchObject(refused)
    await rule(first)
    expect(await undo(home.marco)).toMatchObject(refused)
    expect((await undo()).status).toBe(204)
    expect(await costs()).toEqual(OFF)
  })

  it('refuses a settlement that cannot be', async () => {
    await rule({ from: '2026-06-01' })
    for (const bad of [{ date: '2026-12-31' }, { date: '2026-05-31' }, { date: 'today' }, { amount: 0 }, { amount: -1 }, { amount: 1.5 }, { amount: 2_000_000_001 }, { byMe: 'yes' }]) {
      expect([bad, await settle(100, bad)]).toMatchObject([bad, invalid])
    }
    expect((await settle(2_000_000_000, { date: '2026-06-01' })).status).toBe(200)
  })

  it('lets either of the two say who a row was for, and both read the same', async () => {
    await spent()
    await rule()
    const id = await idOf(-10_000)
    expect((await rowOf(-10_000)).paidFor).toBeNull()
    expect((await paidFor([id], 'partner', home.marco)).status).toBe(204)
    expect((await rowOf(-10_000)).paidFor).toBe('partner')
    expect((await rowOf(-10_000, home.marco)).paidFor).toBe('partner')
    expect((await costs()).balance).toBe(8_000)
    await paidFor([id], 'owner')
    expect((await costs()).balance).toBe(-2_000)
    expect((await paidFor([id], null)).status).toBe(204)
    expect((await rowOf(-10_000)).paidFor).toBeNull()
    expect((await costs()).balance).toBe(3_000)
  })

  it('says who a row was for only on shared spending of an own account', async () => {
    await home.importCsv(home.lea, 'lea', [
      row('2026-05-10', -10_000, 'MIGROS'), row('2026-05-11', 500_000, 'LOHN'), row('2026-05-12', -700, 'UEBERTRAG'), row('2026-05-13', -800, 'UHREN'),
      row('2026-05-14', -900, 'DEPOT'),
    ])
    await home.importCamt([row('2026-06-02', -90_000, 'VERMIETER')])
    await rule()
    await home.lea.send('post', '/transactions/transfer', { ids: [await idOf(-700)] })
    await sortAs(await home.categoryId('invested'), -900)
    await hide(-800, 'TOTAL_ONLY')
    for (const amount of [500_000, -700, -800, -900, -90_000]) {
      expect([amount, await paidFor([await idOf(-10_000), await idOf(amount)], 'partner')]).toMatchObject([amount, invalid])
    }
    expect((await rowOf(-10_000)).paidFor).toBeNull()
    // A refund is spending too, once it is sorted into a category.
    await sortAs(await home.categoryId('groceries'), 500_000)
    expect((await paidFor([await idOf(500_000)], 'partner')).status).toBe(204)
    // Who it was for is not said about the joint account, also not by a row that was moved there.
    await world.prisma.transaction.updateMany({ where: { amount: -90_000 }, data: { paidFor: 'PARTNER' } })
    expect((await rowOf(-90_000)).paidFor).toBeNull()
  })

  it('says it only from the first day on, and an answer from before can still be taken back', async () => {
    await spent()
    await rule({ from: '2026-05-01' })
    expect((await paidFor([await idOf(-10_000)], 'partner')).status).toBe(204)
    await home.lea.send('delete', '/shared-costs/rule')
    await rule({ from: '2026-06-01' })
    // The Undo of the first and of a second answer, while the partner has moved the first day.
    expect((await paidFor([await idOf(-10_000)], 'owner')).status).toBe(204)
    expect((await paidFor([await idOf(-10_000)], null)).status).toBe(204)
    expect(await paidFor([await idOf(-10_000)], 'partner')).toMatchObject(invalid)
    expect((await rowOf(-10_000)).paidFor).toBeNull()
    expect((await paidFor([await idOf(-4_000)], 'partner', home.marco)).status).toBe(204)
  })

  it('private rows count nowhere, and the choice on them comes back with them', async () => {
    await spent()
    await home.importCsv(home.lea, 'lea', [row('2026-07-01', -3_000, 'UHREN')])
    await rule()
    await paidFor([await idOf(-3_000)], 'partner')
    expect([(await costs()).balance, (await costs(home.marco)).balance]).toEqual([6_000, -6_000])
    await hide(-3_000, 'HIDDEN')
    expect([(await costs()).balance, (await costs(home.marco)).balance]).toEqual([3_000, -3_000])
    expect((await costs()).months.map((m) => m.month)).toEqual(['2026-05', '2026-06'])
    await hide(-3_000, 'SHARED')
    expect((await costs()).balance).toBe(6_000)
  })

  it('answers as for an unknown row for the partner’s private one, whatever else is asked', async () => {
    await spent()
    await home.importCsv(home.marco, 'marco', [row('2026-07-01', -3_000, 'GOLD')])
    const secret = await idOf(-3_000, home.marco)
    await hide(-3_000, 'HIDDEN', home.marco)
    const notFound = { status: 404, body: { code: 'not-found' } }
    // Also while nothing is chosen, which alone would be `invalid`.
    expect(await paidFor([secret], 'partner')).toMatchObject(notFound)
    await rule()
    expect(await paidFor([secret], 'partner')).toMatchObject(notFound)
    expect(await paidFor([await idOf(-10_000), secret], null)).toMatchObject(notFound)
  })

  it('switched off and on again', async () => {
    await spent()
    const clothes = await home.categoryId('shopping')
    await rule({ eachOwn: [clothes] })
    await settle(1_000)
    await paidFor([await idOf(-10_000)], 'partner')
    expect((await home.marco.send('delete', '/shared-costs/rule')).status).toBe(204)
    expect(await costs()).toEqual(OFF)
    expect((await rowOf(-10_000)).paidFor).toBe('partner')
    await rule()
    expect(await costs()).toMatchObject({ balance: 8_000, settled: [], eachOwn: [] })
  })

  it('stays off and refuses changes in a household of one', async () => {
    await spent()
    await rule()
    await world.prisma.transaction.deleteMany({ where: { accountId: home.accounts['marco']! } })
    await world.prisma.importBatch.deleteMany({ where: { accountId: home.accounts['marco']! } })
    await world.prisma.account.delete({ where: { id: home.accounts['marco']! } })
    await world.prisma.user.delete({ where: { email: 'marco@example.com' } })
    expect(await costs()).toEqual(OFF)
    expect(await rule()).toMatchObject(invalid)
    expect(await settle(100, {}, home.lea)).toMatchObject(invalid)
    expect(await home.lea.send('delete', '/shared-costs/rule')).toMatchObject(invalid)
    expect(await paidFor([await idOf(-10_000)], 'partner')).toMatchObject(invalid)
  })
})
