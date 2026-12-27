import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { AccountDto, ParsedRow } from '@rappen/core'
import { type EmptyHousehold, emptyHousehold, IBAN, type Person, row, startWorld, type World } from './world.js'

let world: World
let lea: Person, marco: Person
let home: EmptyHousehold
let { accounts, files, importCsv, importCamt, spending } = {} as EmptyHousehold

beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => {
  home = await emptyHousehold(world)
  ;({ accounts, files, importCsv, importCamt, spending, lea, marco } = home)
})

const ledger = async () =>
  (await world.prisma.transaction.findMany({ select: { date: true, amount: true, rawText: true }, orderBy: [{ date: 'asc' }, { amount: 'asc' }, { rawText: 'asc' }] }))
    .map((r) => `${r.date} ${r.amount} ${r.rawText}`)

const coffee = row('2026-11-03', -480, 'KAFI FREIRAUM AARAU')
const november = [
  row('2026-11-01', -258000, 'LIVIA IMMOBILIEN MIETE'), coffee, coffee, row('2026-11-05', -4210, 'MIGROS M AARAU 4412'),
  row('2026-11-09', -1990, 'COOP AARAU'), row('2026-11-12', -4210, 'MIGROS M AARAU 4412'), row('2026-11-25', 386000, 'LOHN SPITAL'),
]

describe.each(['camt.053', 'csv'])('duplicates in %s', (format) => {
  const send = (rows: ParsedRow[]) => (format === 'csv' ? importCsv(lea, 'joint', rows) : importCamt(rows))

  it('changes nothing when the same file comes twice, and keeps both coffees', async () => {
    const first = await send(november)
    expect(first.body.total).toMatchObject({ rows: 7, fresh: 7, known: 0 })
    const before = await ledger()
    expect(before.filter((r) => r.includes('KAFI'))).toHaveLength(2)
    const again = await send(november)
    expect(again.body.total).toMatchObject({ fresh: 0, known: 7 })
    expect(again.body.files[0]).toMatchObject({ seenBefore: true })
    expect(await ledger()).toEqual(before)
  })

  it('gets the same ledger from two overlapping exports as from one long one', async () => {
    await send(november.slice(0, 5))
    const second = await send(november.slice(1))
    expect(second.body.total).toMatchObject({ fresh: 2, known: 4 })
    expect(await ledger()).toEqual(november.map((r) => `${r.date} ${r.amount} ${r.text}`).sort())
  })
})

it('recognises rows across formats', async () => {
  await importCamt(november.map((r, i) => ({ ...r, bankRef: `R${i}` })))
  expect((await importCsv(lea, 'joint', november)).body.total).toMatchObject({ fresh: 0, known: 7 })
})

it('previews exactly what the import then does, without saving anything', async () => {
  const preview = await importCamt(november, '/imports/preview')
  expect(preview.body).toMatchObject({ committed: false, total: { fresh: 7, sorted: 5, review: 2 } })
  expect(await ledger()).toEqual([])
  expect((await lea.get('/imports')).body).toEqual([])
  expect((await importCamt(november)).body.total).toEqual(preview.body.total)
})

it('treats several overlapping files in one go like one', async () => {
  const camt = (rows: ParsedRow[]) => files.toCamt053(IBAN, rows)
  const result = await lea.upload('/imports', [['a.xml', camt(november.slice(0, 5))], ['b.xml', camt(november.slice(1))]])
  expect(result.body.total).toMatchObject({ fresh: 7, known: 4 })
})

it('skips pending bookings', async () => {
  const result = await lea.upload('/imports', [['a.xml', files.toCamt053(IBAN, november, true)]])
  expect(result.body.total).toMatchObject({ fresh: 7, skipped: 1 })
})

it('saves all files or none', async () => {
  const result = await lea.upload('/imports', [['a.xml', files.toCamt053(IBAN, november)], ['b.xml', '<broken>']])
  expect([result.status, result.body]).toEqual([422, { code: 'import-not-ready' }])
  expect(await ledger()).toEqual([])
})

it('explains files it cannot read', async () => {
  const evil = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><Document>&e;</Document>'
  const result = await lea.upload('/imports/preview', [['evil.xml', evil], ['photo.jpg', 'hello'], ['x.csv', 'a;b;c\n1;2;3']])
  expect(result.body.files).toMatchObject([{ problem: 'unsafe-xml' }, { problem: 'unknown-format' }, { status: 'needs-account' }])
  const big = await lea.upload('/imports/preview', [['big.csv', Buffer.alloc(10 * 1024 * 1024 + 1, 'a')]])
  expect([big.status, big.body]).toEqual([413, { code: 'file-too-large' }])
})

it('asks for the columns once and remembers them', async () => {
  const content = files.toBankCsv('x', november)
  const first = await lea.upload('/imports/preview', [['a.csv', content]], [{ accountId: accounts['lea']!, mapping: null }])
  expect(first.body.files[0]).toMatchObject({ status: 'needs-mapping' })
  await importCsv(lea, 'lea', november)
  const later = await lea.upload('/imports/preview', [['b.csv', files.toBankCsv('x', [row('2026-12-01', -100, 'COOP')])]])
  expect(later.body.files[0]).toMatchObject({ status: 'ready', accountId: accounts['lea'] })
})

it('never touches the account of the other person', async () => {
  const result = await importCsv(marco, 'lea', november)
  expect([result.status, result.body]).toEqual([404, { code: 'not-found' }])
})

it('undoes an import completely, including transfers it had linked', async () => {
  await importCsv(marco, 'marco', [row('2026-11-26', -380000, 'DAUERAUFTRAG HAUSHALT')])
  const { body } = await importCamt([row('2026-11-27', 380000, 'GUTSCHRIFT MARCO')])
  expect(body.total).toMatchObject({ transfers: 1 })
  const batchId = (body.files[0] as { batchId: string }).batchId
  expect((await marco.send('delete', `/imports/${batchId}`)).status).toBe(404)
  expect((await lea.send('delete', `/imports/${batchId}`)).status).toBe(204)
  expect(await world.prisma.transaction.findMany({ select: { kind: true, transferPeerId: true, rawText: true } })).toEqual([
    { kind: 'NORMAL', transferPeerId: null, rawText: 'DAUERAUFTRAG HAUSHALT' },
  ])
  expect((await lea.send('delete', `/imports/${batchId}`)).status).toBe(404)
  expect((await importCamt([row('2026-11-27', 380000, 'GUTSCHRIFT MARCO')])).body.total).toMatchObject({ fresh: 1, transfers: 1 })
})

it('asks when a transfer has two possible partners', async () => {
  await importCsv(marco, 'marco', [row('2026-11-11', -20000, 'UEBERTRAG')])
  await importCamt([row('2026-11-11', 20000, 'FERIEN'), row('2026-11-13', 20000, 'FERIEN')])
  const { transfers, groups } = (await marco.get('/review')).body
  expect(transfers).toHaveLength(1)
  expect(transfers[0].candidates).toHaveLength(2)
  expect(groups).toEqual([])
  await marco.send('post', `/transactions/${transfers[0].row.id}/peer`, { peerId: transfers[0].candidates[0].id })
  const after = (await marco.get('/review')).body
  expect(after.transfers).toEqual([])
  expect(after.groups).toHaveLength(1)
})

describe('card bills', () => {
  const purchases = [row('2026-10-05', -9000, 'ZALANDO SE'), row('2026-10-20', -2000, 'TIBITS AARAU')]
  const bill = [row('2026-11-05', -11000, 'VISECA PAYMENT SERVICES')]

  it('count as spending while the card is missing, and never again once it is there', async () => {
    await importCsv(lea, 'lea', bill)
    expect(await spending('2026-11')).toBe(11000)
    expect((await lea.get('/transactions?month=2026-11')).body.rows[0]).toMatchObject({ type: 'missing-card' })
    expect((await lea.get('/review')).body.groups).toEqual([])

    const card = await importCsv(lea, 'visa', [...purchases, row('2026-11-06', 11000, 'IHRE ZAHLUNG BESTEN DANK')])
    expect(await spending('2026-10')).toBe(11000)
    expect((await lea.get('/transactions?month=2026-11')).body.rows.map((r: { type: string }) => r.type).sort()).toEqual(['card-bill', 'transfer'])
    const november = (await lea.get('/overview/2026-11')).body
    expect(november.totals).toMatchObject({ income: 0, fixed: 0, flexible: 0, unsorted: 0 })

    await lea.send('delete', `/imports/${(card.body.files[0] as { batchId: string }).batchId}`)
    expect(await spending('2026-11')).toBe(11000)
  })

  it('are known from every issuer, however they are paid, and a loan or a fee of the same bank is none', async () => {
    const issuers = [
      'Migros Bank Kreditkarte', 'Migros Bank Kreditkarten', 'Migros Bank Kreditkarte Rechnung', 'Migros Bank Kreditkartenrechnung', 'Migros Bank Kreditkarte Cumulus', 'Viseca Payment Services SA', 'Swisscard AECS GmbH',
      'Cembra Money Bank AG', 'Cembra Money Bank Kreditkarte', 'Cornèrcard', 'Cornèr Card', 'Cornèr Banca SA Cornèrcard', 'Topcard Service AG', 'UBS Card Center AG', 'UBS Switzerland AG Kreditkarte', 'UBS Kreditkarte', 'PostFinance Kreditkarte',
      'PostFinance AG Kreditkarten', 'BonusCard.ch AG', 'Bonus Card',
    ]
    const ways = ['', 'LSV ', 'eBill ', 'E-Banking Auftrag an ', 'Zahlung ', 'Zahlung an ']
    const others = [
      'Migros Bank Privatkredit', 'LSV Migros Bank Kreditrate', 'E-Banking Auftrag an Migros Bank Kredit', 'Cembra Privatkredit', 'LSV Cembra Leasing', 'UBS Kreditkarte Jahresbeitrag', 'Migros Bank Kreditkarte Jahresbeitrag',
      'Einkauf UBS Kreditkarte, Denner Seon', 'Einkauf UBS Kreditkarte, Sonnenhof Seon', 'Zahlung PostFinance Kreditkarte Werkhof Thalheim', 'Topcard Skipass Davos', 'Migros Bank AG', 'Cornèr Banca SA',
      'Sonnenhof Seon, Zahlung UBS Kreditkarte', 'Praxis Dr. Meier Zahlung mit PostFinance Kreditkarte', 'TopCard AG 7050 Arosa', 'Cembra Money Bank Kreditvertrag 1234', 'E-Banking Auftrag an Cembra Kredit', 'VISECA KREDITKARTE JAHRESBEITRAG',
    ]
    const bills = issuers.flatMap((name) => ways.map((way) => way + name))
    const texts = [...bills, 'Migros Bank Kreditkarte; 8010 Zürich; Zahlung QR-Rechnung', 'Zahlung an UBS Kreditkarte, 8098 Zürich', ...others]
    await importCamt(texts.map((text, i) => row('2026-11-05', -1000 - i, text)))
    const rows = await world.prisma.transaction.findMany({ select: { rawText: true, isCardBill: true, splits: { select: { categoryId: true } } } })
    expect(rows).toHaveLength(texts.length)
    expect(rows.filter((r) => r.isCardBill === others.includes(r.rawText)).map((r) => r.rawText)).toEqual([])
    expect(rows.filter((r) => r.isCardBill && r.splits[0]!.categoryId)).toEqual([])
  })

  it.each([
    'Swisscard AECS GmbH, Neugasse 18, 8810 Horgen', 'Swisscard AECS GmbH, Cashback American Express, Neugasse 18, 8810 Horgen', 'SWISSCARD AECS GMBH CASHBACK CARDS HORGEN', 'Cembra Money Bank AG, Migros Cumulus', 'Cembra Money Bank AG, Conforama',
    'Cembra Money Bank AG, LIPO Friends Mastercard', 'Cembra Money Bank AG, Fnac', 'Viseca Payment Services SA, Visa Classic, Hagenholzstrasse 56, 8050 Zürich', 'BonusCard.ch AG Visa Bonus Card', 'E-Banking Auftrag an one Viseca Payment Services SA',
    'Swisscard AECS GmbH, Vertrag 12345678', 'Viseca Payment Services SA; Spesen 0.30',
  ])('count nothing twice: %s', async (text) => {
    await importCsv(lea, 'visa', [row('2026-10-10', -50000, 'ZALANDO SE'), row('2026-10-14', -30000, 'HOTEL ADLER')])
    await importCsv(lea, 'lea', [row('2026-10-28', -80000, text), row('2026-10-02', -1000, 'MIGROS AARAU'), row('2026-10-03', -1000, 'COOP AARAU')])
    expect(await spending('2026-10')).toBe(82000)
  })

  it('work in the other order too', async () => {
    await importCsv(lea, 'visa', purchases)
    await importCsv(lea, 'lea', bill)
    expect(await spending('2026-10')).toBe(11000)
    expect(await spending('2026-11')).toBe(0)
  })
})

describe('categories', () => {
  const categoryId = async (key: string) => (await lea.get('/categories')).body.find((c: { key: string }) => c.key === key).id
  const rowsOf = async (text: string) => (await lea.get(`/transactions?q=${encodeURIComponent(text)}`)).body.rows

  it('learns a rule, tells how many rows it changes, never overwrites a manual choice, and can be undone', async () => {
    const werkhof = ['01', '08', '15', '22'].map((d) => row(`2026-11-${d}`, -2000, 'WERKHOF THALHEIM'))
    await importCamt(werkhof)
    const [a, b, c, d] = await rowsOf('werkhof')
    const [gifts, groceries] = [await categoryId('gifts'), await categoryId('groceries')]
    await lea.send('post', '/transactions/category', { ids: [a.id], categoryId: gifts, scope: 'one' })
    expect((await lea.get(`/transactions/${b.id}/affected?categoryId=${groceries}`)).body).toEqual({ count: 2 })
    const { body } = await lea.send('post', '/transactions/category', { ids: [b.id], categoryId: groceries, scope: 'always' })
    expect(body.changed).toBe(3)
    const now = new Map((await rowsOf('werkhof')).map((r: { id: string; splits: { categoryId: string }[] }) => [r.id, r.splits[0]!.categoryId]))
    expect([a, b, c, d].map((r) => now.get(r.id))).toEqual([gifts, groceries, groceries, groceries])

    await importCamt([row('2026-11-29', -900, 'TWINT ZAHLUNG WERKHOF THALHEIM AARAU')])
    expect((await rowsOf('TWINT'))[0].splits[0]).toMatchObject({ categoryId: groceries, source: 'RULE' })

    await lea.send('post', '/transactions/undo', body.undo)
    expect((await rowsOf('werkhof')).filter((r: { splits: { categoryId: string | null }[] }) => r.splits[0]!.categoryId === null)).toHaveLength(3)
    expect((await lea.get('/rules')).body).toEqual([])
  })

  it('prefers a rule for shop and amount', async () => {
    await importCamt([row('2026-11-01', -500, 'MIGROS'), row('2026-11-02', -9000, 'MIGROS')])
    const rows = await rowsOf('migros')
    const small = rows.find((r: { amount: number }) => r.amount === -500)
    const restaurants = await categoryId('restaurants')
    await lea.send('post', '/transactions/category', { ids: [small.id], categoryId: restaurants, scope: 'always', range: { min: null, max: 1000 } })
    await importCamt([row('2026-11-03', -700, 'MIGROS'), row('2026-11-04', -8000, 'MIGROS')])
    const after = await rowsOf('migros')
    expect(after.map((r: { amount: number; splits: { categoryId: string }[] }) => [r.amount, r.splits[0]!.categoryId === restaurants])).toEqual([
      [-8000, false], [-700, true], [-9000, false], [-500, true],
    ])
  })

  it('lets quick changes to the same rows wait for each other', async () => {
    await importCamt(['01', '02', '03'].map((d) => row(`2026-11-${d}`, -2000, 'HOFLADEN SUTER')))
    const ids = (await rowsOf('hofladen')).map((r: { id: string }) => r.id)
    const categories = [await categoryId('gifts'), await categoryId('groceries')]
    const answers = await Promise.all(
      Array.from({ length: 8 }, (_, i) => lea.send('post', '/transactions/category', { ids: i % 2 ? ids : [...ids].reverse(), categoryId: categories[i % 2], scope: 'one' })),
    )
    expect(answers.map((a) => a.status)).toEqual(answers.map(() => 200))
    expect((await rowsOf('hofladen')).map((r: { splits: unknown[] }) => r.splits.length)).toEqual([1, 1, 1])
  })

  it('keeps splits exact, in the api and in the database', async () => {
    await importCamt([row('2026-11-01', -1000, 'COOP CITY')])
    const [r] = await rowsOf('coop')
    const [gifts, groceries] = [await categoryId('gifts'), await categoryId('groceries')]
    const wrong = await lea.send('put', `/transactions/${r.id}/splits`, [{ amount: -300, categoryId: gifts }, { amount: -699, categoryId: groceries }])
    expect([wrong.status, wrong.body.code]).toEqual([422, 'splits-do-not-balance'])
    expect((await lea.send('put', `/transactions/${r.id}/splits`, [{ amount: -300, categoryId: gifts }, { amount: -700, categoryId: groceries }])).status).toBe(200)
    expect((await lea.get('/overview/2026-11')).body.breakdown.map((x: { amount: number }) => x.amount)).toEqual([700, 300])
    await expect(world.prisma.split.updateMany({ where: { transactionId: r.id }, data: { amount: -1 } })).rejects.toThrow()
    await expect(world.prisma.split.deleteMany({ where: { transactionId: r.id } })).rejects.toThrow()
  })
})

it('stores no full card number', async () => {
  await importCamt([row('2026-11-01', -1000, 'KAUF 4444 5555 6666 7777 BUCHLADEN')])
  expect((await ledger())[0]).toBe('2026-11-01 -1000 KAUF XXXX XXXX XXXX 7777 BUCHLADEN')
})

it('lists accounts of the viewer only', async () => {
  const names = async (who: Person) => (await who.get('/accounts')).body.map((a: AccountDto) => a.name)
  expect(await names(lea)).toEqual(['Joint', 'Lea', 'Visa'])
  expect(await names(marco)).toEqual(['Joint', 'Marco'])
})

it('tells the database how much there is now, or it plans as if the tables were empty and takes minutes', async () => {
  const { startWorld, emptyHousehold, row } = await import('./world.js')
  const own = await startWorld()
  const home = await emptyHousehold(own)
  // What happens by itself at a bad moment: rows are gone, and it looks before anything new is there.
  await own.prisma.$executeRawUnsafe('analyze "Transaction", "Split"')
  const known = async () => Number((await own.prisma.$queryRawUnsafe<{ n: number }[]>(`select min(reltuples) n from pg_class where relname in ('Transaction', 'Split')`))[0]!.n)
  expect(await known()).toBe(0)
  const rows = Array.from({ length: 150 }, (_, i) => row('2026-11-05', -100 - i, `SHOP ${i}`))
  await home.importCsv(home.lea, 'lea', rows, '/imports/preview')
  expect(await known()).toBe(0)
  expect((await home.importCsv(home.lea, 'lea', rows)).body.total.fresh).toBe(150)
  expect(await known()).toBeGreaterThan(100)
  await own.stop()
})
