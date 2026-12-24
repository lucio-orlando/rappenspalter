import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { type EmptyHousehold, emptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
let home: EmptyHousehold
let lea: Person, marco: Person
beforeEach(async () => {
  home = await emptyHousehold(world)
  ;({ lea, marco } = home)
})

describe('charged twice', () => {
  const doubles = async (who: Person, month = '2026-11') => (await who.get(`/overview/${month}`)).body.doubles as any[]
  beforeEach(() => home.importCsv(lea, 'lea', [row('2026-11-10', -8900, 'VELO ZENTRUM AARAU'), row('2026-11-12', -8900, 'VELO ZENTRUM AARAU')]))

  it('asks in the month of the second charge, and one answer counts for both people', async () => {
    const [double] = await doubles(lea)
    expect(double).toMatchObject({ amount: 8900, firstDate: '2026-11-10', date: '2026-11-12', claimed: false })
    expect(await doubles(marco)).toEqual([double])
    expect((await marco.send('post', `/transactions/${double.id}/double`, { answer: 'claimed' })).status).toBe(204)
    expect(await doubles(lea)).toEqual([{ ...double, claimed: true }])
    await lea.send('post', `/transactions/${double.id}/double`, { answer: 'fine' })
    expect(await doubles(marco)).toEqual([])
    await lea.send('post', `/transactions/${double.id}/double`, { answer: null })
    expect(await doubles(marco)).toEqual([double])
  })

  it('is over when the refund is imported', async () => {
    await home.importCsv(lea, 'lea', [row('2026-11-25', 8900, 'VELO ZENTRUM AARAU')])
    expect(await doubles(lea)).toEqual([])
  })

  it('keeps waiting for the refund in the months after, but asks only once', async () => {
    await home.importCsv(lea, 'lea', [row('2026-12-03', -1000, 'COOP AARAU')])
    expect(await doubles(lea, '2026-12')).toEqual([])
    const [{ id }] = await doubles(lea)
    await lea.send('post', `/transactions/${id}/double`, { answer: 'claimed' })
    expect(await doubles(lea, '2026-12')).toMatchObject([{ id, claimed: true }])
    await home.importCsv(lea, 'lea', [row('2026-12-05', 8900, 'VELO ZENTRUM AARAU')])
    expect(await doubles(lea, '2026-12')).toEqual([])
  })

  it('tells the partner nothing once one half is private', async () => {
    const [{ id, firstId }] = await doubles(lea)
    await lea.send('post', '/transactions/visibility', { ids: [firstId], visibility: 'HIDDEN' })
    expect(await doubles(marco)).toEqual([])
    await lea.send('post', '/transactions/visibility', { ids: [id], visibility: 'HIDDEN' })
    expect((await marco.send('post', `/transactions/${id}/double`, { answer: 'fine' })).status).toBe(404)
  })
})

describe('a year in one file', () => {
  beforeEach(async () => {
    await home.importCsv(lea, 'lea', [row('2025-12-31', -100, 'COOP AARAU'), row('2026-01-01', -200, 'COOP AARAU'), row('2026-12-08', -12345, 'ZAHNARZT "AM TOR"; AARAU'), row('2026-05-05', -300, '=HYPERLINK("http://x")')])
    await home.importCsv(marco, 'marco', [row('2026-06-01', -7700, 'STEAMGAMES.COM'), row('2026-06-02', -900, 'COOP AARAU')])
    const steam = (await marco.get('/transactions?q=steam')).body.rows[0].id
    await marco.send('post', '/transactions/visibility', { ids: [steam], visibility: 'HIDDEN' })
  })

  it('lists a year with the number and total of all its rows', async () => {
    const { body } = await lea.get('/transactions?month=2026')
    expect(body.rows.map((r: any) => r.amount)).toEqual([-12345, -900, -300, -200])
    expect([body.count, body.total]).toEqual([4, -13745])
    expect((await lea.get('/transactions?month=1850')).status).toBe(400)
  })

  it('counts every row in the total, not only the first hundred, and only the part in the chosen category', async () => {
    await home.importCamt(Array.from({ length: 130 }, (_, i) => row(`2026-03-${String((i % 28) + 1).padStart(2, '0')}`, -1000 - i, 'MIGROS M AARAU 4412')))
    const all = (await lea.get('/transactions?month=2026-03')).body
    expect([all.rows.length, all.count, all.total]).toEqual([100, 130, -(130 * 1000 + (129 * 130) / 2)])
    const [gifts, groceries] = [await home.categoryId('gifts'), await home.categoryId('groceries')]
    await lea.send('put', `/transactions/${all.rows[0].id}/splits`, [{ amount: -400, categoryId: gifts }, { amount: all.rows[0].amount + 400, categoryId: groceries }])
    expect((await lea.get(`/transactions?month=2026-03&category=${gifts}`)).body).toMatchObject({ count: 1, total: -400 })
    const file = (await lea.raw(`/transactions/export?month=2026-03&category=${gifts}`)).text.trim().split('\r\n').slice(1)
    expect(file.map((line) => line.split(';').slice(2, 4))).toEqual([['Gifts', '-4.00']])
  })

  it('writes the same rows as a file that Excel reads and that cannot run anything', async () => {
    const { status, text, headers } = await lea.raw('/transactions/export?month=2026')
    expect(status).toBe(200)
    expect(headers['content-type']).toContain('text/csv')
    expect(headers['content-disposition']).toBe('attachment; filename=rows-2026.csv')
    const lines = text.split('\r\n')
    expect(lines[0]).toBe('\uFEFFDate;Shop;Category;Amount;Currency;Account;Kind;Visible to;Bank text')
    expect(lines).toHaveLength(6) // a header, four rows, and the end of the last line
    expect(lines[1]).toMatch(/^2026-01-01;Coop;Groceries: Supermarket;-2\.00;CHF;Lea;Row;Both;/)
    expect(text).toContain('"ZAHNARZT ""AM TOR""; AARAU"')
    expect(text).toContain(`'=HYPERLINK`)
    expect(text).not.toMatch(/steam/i)
  })

  it('gives nobody the private rows of the other, and marks the own ones', async () => {
    expect((await marco.raw('/transactions/export')).text).toMatch(/2026-06-01;.*;Only you;STEAMGAMES/)
    const own = (await lea.raw('/transactions/export')).text
    expect(own).toContain('2026-06-02')
    expect(own).not.toMatch(/77\.00|2026-06-01/)
  })
})

describe('the goal of last month', () => {
  it('comes back in the next month, once both had finished', async () => {
    await home.importCamt(['10', '11'].flatMap((m) => Array.from({ length: 12 }, (_, i) => row(`2026-${m}-${i + 10}`, -2000 - i, 'TIBITS AARAU'))))
    for (const who of [lea, marco]) await who.send('post', '/check-ins/2026-10/step', { step: 'rate' })
    await world.prisma.checkIn.updateMany({ data: { ratedAt: new Date() } })
    await lea.send('post', '/check-ins/2026-10/goal', { goal: 'Cook on Sundays' })
    expect((await marco.get('/overview/2026-11')).body.goal).toBe('Cook on Sundays')
    expect((await marco.get('/overview/2026-10')).body.goal).toBeNull()
    expect((await marco.get('/check-ins/2026-11')).body.lastGoal).toBe('Cook on Sundays')
    await world.prisma.checkIn.updateMany({ where: { goal: null }, data: { ratedAt: null } })
    expect((await marco.get('/overview/2026-11')).body.goal).toBeNull()
  })
})
