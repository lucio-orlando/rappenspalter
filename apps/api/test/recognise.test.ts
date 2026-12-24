import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { ParsedRow } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const rows = async () => (await home.lea.get('/transactions')).body.rows as any[]
const keyOf = async (text: string) => {
  const { splits } = (await rows()).find((r) => r.text.includes(text))
  return ((await home.lea.get('/categories')).body as { id: string; key: string }[]).find((c) => c.id === splits[0].categoryId)?.key ?? null
}
const kinds = async () => (await world.prisma.transaction.findMany({ select: { kind: true } })).map((r) => r.kind as string)
const send = (list: ParsedRow[], account = 'lea') => home.importCsv(home.lea, account, list)
const hide = async (key: string) => {
  const { id } = (await home.lea.get('/categories')).body.find((c: { key: string }) => c.key === key)
  expect((await home.lea.send('put', `/categories/${id}/hidden`, { hidden: true })).status).toBe(204)
}

/** What the version before the catalogue wrote: merchant, name and key are its literal results, not computed here. */
const BEFORE: [text: string, date: string, amount: number, merchantKey: string, merchantName: string][] = [
  ['KITAG KINO AARAU', '2026-10-03', -1900, 'KINO', 'Kino'],
  ['MIGROS M AARAU 4412', '2026-10-05', -4210, 'MIGROS', 'Migros'],
  ['COOP PRONTO SUHR', '2026-10-06', -890, 'COOP PRONTO', 'Coop Pronto'],
  ['COOP MOBILE', '2026-10-07', -1995, 'COOP', 'Coop'],
  ['LAEDERACH BERN', '2026-10-08', -2450, 'LAEDERACH', 'Laederach'],
  ['STEUERAMT AARAU', '2026-10-09', -82000, 'TAX OFFICE', 'Tax office'],
  ['NIRGENDWO HANDELS GMBH', '2026-10-10', -700, 'NIRGENDWO HANDELS GMBH', 'Nirgendwo Handels GmbH'],
  ['MANOR AARAU', '2026-10-11', -5400, 'MANOR', 'Manor'],
]
async function importedBefore() {
  const accountId = home.accounts['lea']!
  for (const [text, date, amount, key, name] of BEFORE) {
    const merchant = randomUUID()
    const id = randomUUID()
    // Together: the database checks that a row and its splits add up.
    await world.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`INSERT INTO "Merchant" ("id", "householdId", "key", "name", "beforeCatalogue") VALUES (${merchant}, ${home.householdId}, ${key}, ${name}, true)`
      await tx.$executeRaw`INSERT INTO "Transaction" ("id", "householdId", "accountId", "date", "amount", "currency", "rawText", "merchantId", "dedupeKey")
        VALUES (${id}, ${home.householdId}, ${accountId}, ${date}, ${amount}, 'CHF', ${text}, ${merchant}, ${`${accountId}|${date}|${amount}|CHF|${key}`})`
      await tx.split.create({ data: { transactionId: id, amount } })
    })
  }
}

/** Teaches the shop of the first row, sends money to it, and says which merchant and category every row has in the end. */
async function shopThatWasTaught(first: ParsedRow) {
  await send([first])
  const { id } = (await rows()).find((r) => r.date === first.date)
  await home.lea.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId('gifts'), scope: 'always' })
  await send([row('2026-11-15', -8000, 'Dauerauftrag Manor')])
  await send([row('2026-12-03', -6100, 'MANOR AARAU'), row('2026-12-04', -6200, 'MANOR FILIALE BASEL')])
  return (await rows()).filter((r) => r.text.toUpperCase().includes('MANOR')).map((r) => [r.merchantId, r.splits[0].categoryId])
}
/** Which merchants the texts end up with, every text a file of its own. */
async function shopsOf(texts: string[]) {
  for (const [i, text] of texts.entries()) await send([row(`2026-11-${10 + i}`, -1900 - i, text)])
  const all = await rows()
  return texts.map((text) => all.find((r) => r.text === text).merchantId as string)
}

describe('a household from before the catalogue', () => {
  beforeEach(importedBefore)
  it('imports the same file again without a single new row', async () => {
    const { body } = await send(BEFORE.map(([text, date, amount]) => row(date, amount, text)))
    expect(body.total).toMatchObject({ rows: 8, fresh: 0, known: 8 })
    expect(await rows()).toHaveLength(8)
    expect(await world.prisma.merchant.count()).toBe(8)
  })
  it('keeps its shops, and with them what it has learned about them', async () => {
    const old = (await rows()).find((r) => r.text.includes('KITAG'))
    await home.lea.send('post', '/transactions/category', { ids: [old.id], categoryId: await home.categoryId('gifts'), scope: 'always' })
    await send([row('2026-11-02', -2100, 'KITAG KINO AARAU'), row('2026-11-03', -900, 'LAEDERACH ZUERICH')])
    const [cinema, sweets] = ['2026-11-02', '2026-11-03'].map((date) => async () => (await rows()).find((r) => r.date === date))
    expect(await cinema!()).toMatchObject({ merchantId: old.merchantId, merchantName: 'Kino', splits: [{ categoryId: await home.categoryId('gifts') }] })
    expect(await sweets!()).toMatchObject({ merchantName: 'Laederach', splits: [{ categoryId: await home.categoryId('restaurants.sweets') }] })
  })
})

describe('the old name of a shop, when only a hidden row still has it', () => {
  beforeEach(importedBefore)
  const nameAfter = async (who: typeof home.lea, account: string) => {
    await home.importCsv(who, account, [row('2026-11-02', -2100, 'KITAG KINO AARAU')])
    return (await who.get('/transactions?from=2026-11-02&to=2026-11-02')).body.rows[0].merchantName
  }
  const hideOld = async (visibility: string) =>
    home.lea.send('post', '/transactions/visibility', { ids: (await rows()).filter((r) => r.text.includes('KITAG')).map((r) => r.id), visibility })

  it.each(['HIDDEN', 'TOTAL_ONLY'])('says nothing to the partner: %s', async (visibility) => {
    expect((await hideOld(visibility)).status).toBe(200)
    expect(await nameAfter(home.marco, 'marco')).toBe('Kitag')
  })
  it('stays for the one whose row it is, but not where the partner reads it too', async () => {
    await hideOld('HIDDEN')
    expect(await nameAfter(home.lea, 'joint')).toBe('Kitag')
    await world.prisma.transaction.deleteMany({ where: { date: '2026-11-02' } })
    expect(await nameAfter(home.lea, 'lea')).toBe('Kino')
  })
  it('does not come back once the new one stands in rows everybody can see', async () => {
    await hideOld('HIDDEN')
    expect(await nameAfter(home.marco, 'joint')).toBe('Kitag')
    expect((await home.lea.send('post', '/transactions/visibility', { ids: (await rows()).filter((r) => r.date === '2026-10-06').map((r) => r.id), visibility: 'SHARED' })).status).toBe(200)
    for (const [who, account, date] of [[home.marco, 'joint', '2026-11-09'], [home.lea, 'lea', '2026-11-16'], [home.marco, 'marco', '2026-11-23']] as const) {
      await home.importCsv(who, account, [row(date, -1900, 'KITAG KINO AARAU')])
      expect([date, (await rows()).find((r) => r.date === date).merchantName]).toEqual([date, 'Kitag'])
    }
  })
  it('stays for the one who cannot see the rows with the new one', async () => {
    await hideOld('HIDDEN')
    expect(await nameAfter(home.marco, 'marco')).toBe('Kitag')
    const { id } = (await home.marco.get('/transactions?from=2026-11-02&to=2026-11-02')).body.rows[0]
    await home.marco.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' })
    await home.importCsv(home.lea, 'lea', [row('2026-11-09', -1900, 'KITAG KINO AARAU')])
    expect((await rows()).find((r) => r.date === '2026-11-09').merchantName).toBe('Kino')
  })
  it('stays for both while a row is shared, and for the one who taught it when its rows are gone', async () => {
    expect(await nameAfter(home.marco, 'marco')).toBe('Kino')
    const { id } = (await rows()).find((r) => r.text.includes('MANOR'))
    await home.lea.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId('gifts'), scope: 'always' })
    await world.prisma.transaction.deleteMany({ where: { date: '2026-10-11' } })
    await send([row('2026-12-03', -6100, 'MANOR AARAU')])
    expect(await keyOf('MANOR')).toBe('gifts')
  })
})

describe('one shop is one merchant', () => {
  it('after money was sent to it, and what was taught still counts', async () => {
    const all = await shopThatWasTaught(row('2026-11-03', -5400, 'MANOR AARAU'))
    expect(all).toEqual(Array(4).fill([all[0]![0], await home.categoryId('gifts')]))
  })
  it('in a household from before too, where it keeps the merchant it had', async () => {
    await importedBefore()
    const { merchantId } = (await rows()).find((r) => r.text === 'MANOR AARAU')
    expect(await shopThatWasTaught(row('2026-11-03', -5400, 'MANOR AARAU'))).toEqual(Array(5).fill([merchantId, await home.categoryId('gifts')]))
  })
  it('and not several, because one of them has a general name', async () => {
    const ids = await shopsOf(['KINO AARAU', 'KITAG AARAU', 'PATHE DIETLIKON', 'KINO REX BERN'])
    expect(new Set(ids).size).toBe(4)
  })
  it('and nobody with the same name', async () => {
    const ids = await shopsOf(['TWINT an Selma', 'SELMA FINANCE AG', 'TWINT an Manor, Peter', 'MANOR AARAU'])
    expect(new Set(ids).size).toBe(4)
  })
})

describe('where a new row goes', () => {
  it('into the subcategory, under the name in the catalogue', async () => {
    await send([row('2026-11-02', -2450, 'LAEDERACH BERN'), row('2026-11-03', -4210, 'MIGROS M AARAU 4412'), row('2026-11-04', -1995, 'COOP MOBILE'), row('2026-11-05', -1990, 'COOP AARAU')])
    expect([await keyOf('LAEDERACH'), await keyOf('MIGROS'), await keyOf('COOP MOBILE')]).toEqual(['restaurants.sweets', 'groceries.supermarket', 'phone-internet.mobile'])
    expect((await rows()).map((r) => r.merchantName).sort()).toEqual(['Coop', 'CoopMobile', 'Läderach', 'Migros'])
    // A month later, with Coop known, the phone is still not Coop.
    await send([row('2026-12-04', -1995, 'COOP MOBILE')])
    expect((await rows()).filter((r) => r.merchantName === 'CoopMobile')).toHaveLength(2)
  })
  it('into the main category when the household has hidden the part, and to Review when that is hidden too', async () => {
    await hide('restaurants.sweets')
    await send([row('2026-11-02', -2450, 'LAEDERACH BERN')])
    expect(await keyOf('LAEDERACH')).toBe('restaurants')
    await hide('groceries')
    await send([row('2026-11-03', -4210, 'MIGROS M AARAU 4412')])
    expect(await keyOf('MIGROS')).toBeNull()
  })
  it('back into the category of the shop when money comes in', async () => {
    await send([row('2026-11-02', 5000, 'ZALANDO SE BERLIN'), row('2026-11-03', 12000, 'HELSANA LEISTUNGSABRECHNUNG'), row('2026-11-04', 386000, 'LOHN SPITAL')])
    expect([await keyOf('ZALANDO'), await keyOf('HELSANA'), await keyOf('LOHN')]).toEqual(['shopping.clothes', 'income.insurance-refund', 'income.salary'])
  })
  it('does not take an instalment for a card bill', async () => {
    await send([row('2026-11-02', -35000, 'CEMBRA LEASING'), row('2026-11-03', -40000, 'CEMBRA MONEY BANK')])
    expect(await keyOf('CEMBRA LEASING')).toBe('loans.leasing')
    expect((await world.prisma.transaction.findMany({ where: { isCardBill: true }, select: { rawText: true } })).map((r) => r.rawText)).toEqual(['CEMBRA MONEY BANK'])
  })
})

describe('Review', () => {
  const group = async (name: string) => (await home.lea.get('/review')).body.groups.find((g: { merchantName: string }) => g.merchantName === name)
  it('offers first what the catalogue only supposes', async () => {
    await send([row('2026-11-02', -1200, 'KAFI FREIRAUM AARAU'), row('2026-11-03', -6000, 'BACHMANN PETER')])
    expect(await group('Kafi Freiraum')).toMatchObject({ confident: true, likely: expect.arrayContaining([await home.categoryId('restaurants.coffee')]) })
    expect((await group('Kafi Freiraum')).likely[0]).toBe(await home.categoryId('restaurants.coffee'))
  })
  it('offers what this shop was before that, and the main category when the part is hidden', async () => {
    await hide('restaurants.coffee')
    await send([row('2026-11-02', -1200, 'KAFI FREIRAUM AARAU')])
    expect((await group('Kafi Freiraum')).likely[0]).toBe(await home.categoryId('restaurants'))
    await home.lea.send('post', '/transactions/category', { ids: [(await rows())[0].id], categoryId: await home.categoryId('gifts'), scope: 'one' })
    await send([row('2026-11-09', -1300, 'KAFI FREIRAUM AARAU')])
    expect((await group('Kafi Freiraum')).likely.slice(0, 2)).toEqual([await home.categoryId('gifts'), await home.categoryId('restaurants')])
  })
  it('offers income for money nobody knows', async () => {
    await send([row('2026-11-02', 1200, 'NIRGENDWO HANDELS GMBH')])
    expect((await group('Nirgendwo Handels GmbH')).likely[0]).toBe(await home.categoryId('income'))
  })
})

describe('money between own accounts', () => {
  it.each([
    ['UEBERWEISUNG FERIEN RESTAURANT', 'GUTSCHRIFT LEA BRUNNER'], ['LEA BRUNNER MIETE', 'GUTSCHRIFT VON LEA BRUNNER MIETE'], ['UBS SWITZERLAND AG SPAREN', 'EINZAHLUNG LEA BRUNNER'], ['SAEULE 3A', 'GUTSCHRIFT SPARKONTO'],
    ['UEBERTRAG LOHN', 'GUTSCHRIFT LOHN LEA'], ['MIGROS BANK AG', 'GUTSCHRIFT MIGROS BANK LEA BRUNNER'], ['BANCOMAT AARAU', 'EINZAHLUNG BANCOMAT'], ['BANCOMAT AARAU', 'EINZAHLUNG POST CH AG AARAU'], ['BANCOMAT AARAU', 'EINZAHLUNG POSTSTELLE 5000 AARAU'], ['BANCOMAT AARAU', 'BAREINZAHLUNG DIE POST AARAU'],
    ['BALOISE BANK AG', 'GUTSCHRIFT BALOISE BANK AG LEA BRUNNER'], ['HELVETIA VERSICHERUNGEN SAEULE 3A', 'GUTSCHRIFT LEA BRUNNER'], ['SWISSQUOTE BANK SA', 'GUTSCHRIFT SWISSQUOTE BANK SA'],
  ])('%s is no spending', async (out, into) => {
    await send([row('2026-11-05', -50000, out)])
    expect((await home.importCsv(home.lea, 'joint', [row('2026-11-06', 50000, into)])).body.total.transfers).toBe(1)
    expect(await kinds()).toEqual(['TRANSFER', 'TRANSFER'])
  })
  it('is not what a shop was paid and somebody sent on the same day', async () => {
    await send([row('2026-11-05', -5000, 'LAEDERACH BERN'), row('2026-11-05', -7000, 'E-Banking Auftrag an Helsana Versicherungen AG')])
    await home.importCsv(home.lea, 'joint', [row('2026-11-06', 5000, 'GUTSCHRIFT LEA BRUNNER'), row('2026-11-06', 7000, 'GUTSCHRIFT LEA BRUNNER')])
    expect(new Set(await kinds())).toEqual(new Set(['NORMAL']))
  })
})
