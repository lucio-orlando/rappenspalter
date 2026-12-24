import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { guessMapping } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, IBAN, type Person, row, startWorld, type World } from './world.js'

// Ways a review found to learn what the partner had hidden.
let world: World, home: EmptyHousehold
beforeAll(async () => { process.env['APP_TODAY'] = '2026-12-10'; world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })
const rows = async (who: Person, q = '') => (await who.get(`/transactions${q}`)).body.rows as any[]
const amounts = async (who: Person) => (await rows(who)).map((r) => r.amount).sort((a, b) => a - b)
const hide = async (q: string) => home.lea.send('post', '/transactions/visibility', { ids: (await rows(home.lea, `?q=${q}`)).map((r) => r.id), visibility: 'HIDDEN' })

describe('what a card bill gives away', () => {
  const purchases = [row('2026-10-05', -80000, 'Ikea Spreitenbach'), row('2026-10-06', -20000, 'Goldschmied Weber')]
  it('stays hidden when it was matched with the payment on the card like a transfer', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-25', -100000, 'Uebertrag Kreditkarte')])
    await home.importCsv(home.lea, 'visa', [...purchases, row('2026-10-26', 100000, 'Zahlung Konto')])
    await hide('goldschmied')
    const bank = (await rows(home.lea, '?q=uebertrag'))[0]
    expect(bank.type).toBe('transfer')
    expect(await amounts(home.marco)).toEqual([-80000])
    expect((await home.marco.send('post', '/transactions/not-transfer', { ids: [bank.id] })).status).toBe(404)
    expect((await home.lea.send('post', '/transactions/not-transfer', { ids: [bank.id] })).status).toBe(204)
  })
  it('is hidden once its owner says that it pays a card, and can come back', async () => {
    await home.importCsv(home.lea, 'visa', purchases)
    await home.importCsv(home.lea, 'lea', [row('2026-10-25', -100000, 'Cumulus-Mastercard Cembra')])
    await hide('goldschmied')
    const bill = (await rows(home.lea, '?q=cembra'))[0]
    expect((await home.marco.send('post', '/transactions/transfer', { ids: [bill.id], paysCard: true })).status).toBe(404)
    expect((await home.lea.send('post', '/transactions/transfer', { ids: [bill.id], paysCard: true })).status).toBe(204)
    expect(await amounts(home.marco)).toEqual([-80000])
    expect((await rows(home.lea, '?q=cembra'))[0]).toMatchObject({ type: 'card-bill', byHand: true })
    // The next import leaves it alone.
    await home.importCsv(home.lea, 'lea', [row('2026-11-25', -700, 'Kiosk')])
    expect((await rows(home.lea, '?q=cembra'))[0].type).toBe('card-bill')
    expect(await home.spending('2026-10')).toBe(80000)
    await home.lea.send('post', '/transactions/not-transfer', { ids: [bill.id] })
    expect((await rows(home.lea, '?q=cembra'))[0]).toMatchObject({ type: 'normal', byHand: true })
    expect(await amounts(home.marco)).toEqual([-100000, -80000, -700])
  })
})

it('older months on a card of the partner do not show', async () => {
  await home.importCsv(home.marco, 'marco', [row('2026-10-05', -80000, 'Ikea'), row('2026-11-05', -8000, 'Migros')])
  const seen = async () => [(await home.marco.get('/overview/2026-11')).body.history.map((m: any) => m.month), (await home.marco.get('/check-ins/2026-05')).status]
  const before = await seen()
  await home.importCsv(home.lea, 'visa', [row('2026-05-26', 100000, 'IHRE ZAHLUNG BESTEN DANK'), row('2026-05-20', -7000, 'Goldschmied'), row('2026-05-21', -7000, 'Goldschmied')])
  await hide('goldschmied')
  expect(await seen()).toEqual(before)
})

it('which account of the partner a row is on is not told', async () => {
  await home.importCsv(home.lea, 'visa', [row('2026-10-05', -80000, 'Ikea')])
  expect((await rows(home.marco))[0]).toMatchObject({ owner: 'partner', accountName: null })
  expect((await rows(home.lea))[0].accountName).toBe('Visa')
  expect((await home.marco.raw('/transactions/export?from=2026-10-01&to=2026-10-31')).text).not.toContain('Visa')
})

describe('files that are broken on purpose', () => {
  const wrap = (inner: string) => `<?xml version="1.0"?><Document><BkToCstmrStmt><Stmt><Acct><Id><IBAN>${IBAN}</IBAN></Id></Acct>${inner}</Stmt></BkToCstmrStmt></Document>`
  it.each([['deep', '<a>'.repeat(2000) + '</a>'.repeat(2000)], ['prototype', '<__proto__><Ntry/></__proto__>']])('%s', async (_, inner) => {
    const { status, body } = await home.lea.upload('/imports/preview', [['x.xml', wrap(inner)]])
    expect([status, body.files[0]]).toMatchObject([200, { status: 'problem', problem: 'broken-xml' }])
  })
  it('too many rows are refused with a word about it', async () => {
    const csv = 'Datum;Text;Betrag\n' + Array.from({ length: 30_001 }, (_, i) => `01.11.2026;Laden${i.toString(36)}x;-1.00`).join('\n')
    const { body } = await home.lea.upload('/imports/preview', [['x.csv', csv]], [{ accountId: home.accounts['lea']!, mapping: guessMapping(csv, 'utf-8') }])
    expect(body.files[0]).toMatchObject({ status: 'problem', problem: 'too-large' })
  }, 30_000)
})
