import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { type EmptyHousehold, emptyHousehold, IBAN, row, startWorld, type World } from './world.js'

// What an independent review of the changes found.
let world: World
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
let home: EmptyHousehold
beforeEach(async () => { home = await emptyHousehold(world) })

describe('a rule from a private row', () => {
  const range = { min: 36000, max: 54000 }
  const text = 'MIGROS M AARAU 4412'
  const hideAndTeach = async () => {
    await home.importCsv(home.marco, 'marco', [row('2026-11-05', -45000, text), row('2026-11-06', -46000, text)])
    const ids = (await home.marco.get('/transactions?q=migros')).body.rows.filter((r: any) => r.owner === 'me').map((r: any) => r.id)
    const hidden = ids[1]
    await home.marco.send('post', '/transactions/visibility', { ids: [hidden], visibility: 'HIDDEN' })
    const gifts = await home.categoryId('gifts')
    const { body: counted } = await home.marco.get(`/transactions/${hidden}/affected?categoryId=${gifts}&min=${range.min}&max=${range.max}`)
    const { body: changed } = await home.marco.send('post', '/transactions/category', { ids: [hidden], categoryId: gifts, scope: 'always', range })
    return { counted, changed }
  }

  it('changes no row the partner can see, at once or later on the joint account', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-05', -44000, text)])
    await home.importCamt([row('2026-10-06', -43000, text)])
    const before = (await home.lea.get('/transactions')).body.rows
    const { counted, changed } = await hideAndTeach()
    expect([counted.count, changed.changed]).toEqual([0, 1])
    const after = (await home.lea.get('/transactions')).body.rows
    expect(after.filter((r: any) => r.owner !== 'partner')).toEqual(before)
    await home.importCamt([row('2026-12-01', -42000, text)], '/imports', home.marco)
    const joint = (await home.lea.get('/transactions?month=2026-12')).body.rows[0]
    expect(joint.splits[0]).toMatchObject({ categoryId: await home.categoryId('groceries.supermarket'), source: 'SHOP' })
  })

  it('works for its owner, and the partner is not told that a rule was at work', async () => {
    await hideAndTeach()
    await home.importCsv(home.marco, 'marco', [row('2026-12-02', -41000, text)])
    const latest = async (who: typeof home.lea) => (await who.get('/transactions?month=2026-12')).body.rows[0].splits[0]
    expect(await latest(home.marco)).toMatchObject({ categoryId: await home.categoryId('gifts'), source: 'RULE_RANGE' })
    expect((await latest(home.lea)).source).toBe('MANUAL')
    const id = (await home.lea.get('/transactions?month=2026-12')).body.rows[0].id
    const { body } = await home.lea.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId('other'), scope: 'one' })
    expect(JSON.stringify(body)).not.toContain('RULE')
  })
})

describe('an IBAN learned from a file', () => {
  const other = 'CH9300762011623852957'
  const send = (day: string, account?: string) =>
    home.lea.upload('/imports', [['a.xml', home.files.toCamt053(other, [row(day, -1000, 'COOP')])]], account ? [{ accountId: home.accounts[account]!, mapping: null }] : [])

  it('is forgotten when the import that taught it is taken back, so that a wrong pick can be corrected', async () => {
    const { body } = await send('2026-11-01', 'lea')
    await home.lea.send('delete', `/imports/${(body.files[0] as any).batchId}`)
    const preview = await home.lea.upload('/imports/preview', [['a.xml', home.files.toCamt053(other, [row('2026-11-01', -1000, 'COOP')])]], [])
    expect(preview.body.files[0]).toMatchObject({ status: 'needs-account' })
  })
  it('stays while another file of that account is still here, and when it was typed in', async () => {
    const first = ((await send('2026-11-01', 'lea')).body.files[0] as any).batchId
    const second = ((await send('2026-11-02')).body.files[0] as any).batchId
    await home.lea.send('delete', `/imports/${first}`)
    expect((await world.prisma.account.findUniqueOrThrow({ where: { id: home.accounts['lea']! } })).iban).toBe(other)
    await home.lea.send('delete', `/imports/${second}`)
    expect((await world.prisma.account.findUniqueOrThrow({ where: { id: home.accounts['lea']! } })).iban).toBeNull()
    const joint = ((await home.importCamt([row('2026-11-01', -1000, 'COOP')])).body.files[0] as any).batchId
    await home.lea.send('delete', `/imports/${joint}`)
    expect((await world.prisma.account.findUniqueOrThrow({ where: { id: home.accounts['joint']! } })).iban).toBe(IBAN)
  })
})

describe('undo', () => {
  beforeEach(() => home.importCsv(home.marco, 'marco', [row('2026-11-05', -7700, 'VELO ZENTRUM AARAU')]))
  const mine = async () => (await home.marco.get('/transactions')).body.rows.find((r: any) => r.owner === 'me')

  it('of a category does not show a row again that was hidden in between', async () => {
    const { id } = await mine()
    const { body } = await home.marco.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId('gifts'), scope: 'one' })
    await home.marco.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' })
    await home.marco.send('post', '/transactions/undo', body.undo)
    expect((await mine()).visibility).toBe('HIDDEN')
    expect((await home.lea.get('/transactions')).body.count).toBe(0)
  })
  it('that hides a row again also hides the rule made in between', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-05', -3000, 'VELO ZENTRUM AARAU')])
    const { id } = await mine()
    await home.marco.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' })
    const { body } = await home.marco.send('post', '/transactions/visibility', { ids: [id], visibility: 'SHARED' })
    await home.marco.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId('gifts'), scope: 'always', range: { min: 7000, max: 8000 } })
    expect((await home.lea.get('/rules')).body).toHaveLength(1)
    await home.marco.send('post', '/transactions/undo', body.undo)
    expect((await home.lea.get('/rules')).body).toEqual([])
  })
})

it('lets many households change something at the same moment', async () => {
  const ids = await Promise.all(Array.from({ length: 14 }, async (_, i) => (await world.prisma.household.create({ data: { name: `H${i}` } })).id))
  const work = (id: string) => world.prisma.exclusively(id, () => world.prisma.$transaction((tx) => tx.household.count({ where: { id } })))
  expect(await Promise.all(ids.map(work))).toEqual(ids.map(() => 1))
}, 30_000)

describe('one answer for a shop, with single rows that go elsewhere', () => {
  const pay = (amount: number, day: string) => row(`2026-11-${day}`, amount, 'ZWIEBELFISCH HALDER')
  const rows = async (who = home.lea) => (await who.get('/transactions')).body.rows as any[]
  const placed = async () => Object.fromEntries((await rows()).map((r) => [r.amount, [r.splits[0].categoryId, r.splits[0].source]]))
  const start = async () => {
    await home.importCamt([pay(-1000, '01'), pay(-2000, '02'), pay(-3000, '03')])
    const [group] = (await home.lea.get('/review')).body.groups
    expect(group.rows).toHaveLength(3)
    const idOf = (amount: number) => group.rows.find((r: any) => r.amount === amount).id as string
    return { ids: [idOf(-1000), idOf(-2000)], odd: idOf(-3000), groceries: await home.categoryId('groceries'), gifts: await home.categoryId('gifts') }
  }

  it('saves both at once, learns only the answer for the shop, and takes both back together', async () => {
    const { ids, odd, groceries, gifts } = await start()
    const { status, body } = await home.lea.send('post', '/transactions/category', { ids, categoryId: groceries, scope: 'always', apart: [{ id: odd, categoryId: gifts }] })
    expect([status, body.changed]).toEqual([200, 3])
    expect(await placed()).toEqual({ [-1000]: [groceries, 'MANUAL'], [-2000]: [groceries, 'MANUAL'], [-3000]: [gifts, 'MANUAL'] })
    await home.importCamt([pay(-3000, '20')])
    expect((await rows()).filter((r) => r.amount === -3000).map((r) => r.splits[0].categoryId).sort()).toEqual([gifts, groceries].sort())
    expect((await home.lea.send('post', '/transactions/undo', body.undo)).status).toBe(204)
    expect((await rows()).filter((r) => [...ids, odd].includes(r.id)).map((r) => r.splits[0].categoryId)).toEqual([null, null, null])
  })

  it('refuses a row that is named twice, and does nothing at all when one of them cannot be seen', async () => {
    const { ids, odd, groceries, gifts } = await start()
    const send = async (apart: unknown) => (await home.lea.send('post', '/transactions/category', { ids, categoryId: groceries, scope: 'always', apart })).status
    expect(await send([{ id: ids[0], categoryId: gifts }])).toBe(400)
    expect(await send([{ id: odd, categoryId: gifts }, { id: odd, categoryId: groceries }])).toBe(400)
    await home.importCsv(home.marco, 'marco', [row('2026-11-05', -7700, 'BIJOUTERIE HALDER')])
    const hidden = (await rows(home.marco)).find((r) => r.amount === -7700).id
    await home.marco.send('post', '/transactions/visibility', { ids: [hidden], visibility: 'HIDDEN' })
    expect(await send([{ id: hidden, categoryId: gifts }])).toBe(404)
    expect(await send([{ id: odd, categoryId: '00000000-0000-4000-8000-000000000000' }])).toBe(404)
    expect((await rows()).map((r) => r.splits[0].categoryId)).toEqual([null, null, null])
  })
})
