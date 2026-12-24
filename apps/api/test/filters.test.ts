import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => {
  home = await emptyHousehold(world)
  await home.importCsv(home.lea, 'lea', [
    row('2026-10-25', 500000, 'LOHN'), row('2026-10-05', -2000, 'MIGROS AARAU'), row('2026-11-05', -30000, 'MIGROS AARAU'), row('2026-11-06', 1000, 'MIGROS AARAU'),
    row('2026-11-07', -50000, 'SWISSQUOTE BANK'), row('2026-11-08', -700, 'UNBEKANNTER LADEN'), row('2026-11-09', 900, 'UNBEKANNTE GUTSCHRIFT'),
  ])
  await home.importCsv(home.marco, 'marco', [row('2026-11-10', -4000, 'SBB CFF FFS')])
})
const list = async (query: string, who = home.lea) => (await who.get(`/transactions?${query}`)).body
const amounts = async (query: string, who = home.lea) => (await list(query, who)).rows.map((r: any) => r.amount)

describe('filtering all spending', () => {
  it('shows spending as the month counts it: with refunds, without income and investments', async () => {
    const body = await list('type=spending&month=2026-11')
    expect(body.rows.map((r: any) => r.amount)).toEqual([-4000, -700, 1000, -30000])
    const { totals } = (await home.lea.get('/overview/2026-11')).body
    expect(-body.total).toBe(totals.fixed + totals.flexible + totals.unsorted)
  })
  it('shows income', async () => {
    expect(await amounts('type=income')).toEqual([900, 500000])
  })
  it('says where it went, by main category, the largest first', async () => {
    const { parts } = await list('type=spending&month=2026-11')
    expect(parts).toEqual([
      { categoryId: await home.categoryId('groceries'), total: -29000 }, { categoryId: await home.categoryId('transport'), total: -4000 }, { categoryId: null, total: -700 },
    ])
    expect((await list('month=2026-11')).parts).toEqual([])
  })
  it('knows days, amounts in both directions, and accounts', async () => {
    expect(await amounts('from=2026-11-06&to=2026-11-08')).toEqual([-700, -50000, 1000])
    expect(await amounts('min=1000&max=4000')).toEqual([-4000, 1000, -2000])
    expect(await amounts('min=100000')).toEqual([500000])
    expect(await amounts('account=partner')).toEqual([-4000])
    expect(await amounts(`account=${home.accounts['lea']}&month=2026-11&type=spending`)).toEqual([-700, 1000, -30000])
  })
  it('sorts by size', async () => {
    expect(await amounts('type=spending&sort=amount')).toEqual([-30000, -4000, -2000, -700, 1000])
    expect(await amounts('type=income&sort=amount')).toEqual([500000, 900])
  })
  it('finds nothing in an account of the partner, whatever is shared from it', async () => {
    expect(await amounts(`account=${home.accounts['marco']}`)).toEqual([])
  })
  it('saves exactly what is shown', async () => {
    const { text } = await home.lea.raw('/transactions/export?type=spending&month=2026-11')
    expect(text.trim().split('\r\n')).toHaveLength(5)
    expect(text).not.toContain('Swissquote')
  })
  it('says the same everywhere about what is spending: list, file, Month and tag', async () => {
    const places = ['housing', 'groceries', 'income', 'invested', null]
    const days = places.flatMap((key, i) => [-1, 1].map((sign, j) => ({ key, amount: sign * (10_000 + 1000 * i + 100 * j), date: `2026-09-${10 + 2 * i + j}` })))
    // One split over every kind, a card bill without details, and two that never count.
    await home.importCsv(home.lea, 'lea', [
      ...days.map(({ amount, date }, i) => row(date, amount, `LADENXY ${'ABCDEFGHIJ'[i]!.repeat(4)}`)),
      row('2026-09-25', -1500, 'KAUFHAUSXY'), row('2026-09-26', -2600, 'VISECA PAYMENT SERVICES'), row('2026-09-27', -7, 'HINXY'), row('2026-09-28', 9, 'HERXY'),
    ])
    const all = (await list('month=2026-09')).rows as any[]
    const of = (amount: number) => all.find((r) => r.amount === amount).id as string
    for (const { key, amount } of days) {
      if (key) await home.lea.send('post', '/transactions/category', { ids: [of(amount)], categoryId: await home.categoryId(key), scope: 'one' })
    }
    const parts = await Promise.all(['housing', 'groceries', 'income', 'invested'].map(async (key, i) => ({ amount: -100 * (i + 1), categoryId: await home.categoryId(key) })))
    await home.lea.send('put', `/transactions/${of(-1500)}/splits`, [...parts, { amount: -500, categoryId: parts[1]!.categoryId }])
    await home.lea.send('post', '/transactions/transfer', { ids: [of(-7), of(9)] })

    const shown = await list('type=spending&month=2026-09')
    const { totals } = (await home.lea.get('/overview/2026-09')).body
    const tag = (await home.lea.send('post', '/tags', { name: 'All' })).body.id as string
    await home.lea.send('post', `/tags/${tag}/rows`, { add: shown.rows.map((r: any) => r.id), remove: [] })
    const file = async (type: string) => {
      const [head, ...lines] = (await home.lea.raw(`/transactions/export?type=${type}&month=2026-09`)).text.replace('\uFEFF', '').trim().split('\r\n').map((l: string) => l.split(';'))
      const at = head!.findIndex((name: string) => /amount/i.test(name))
      return Math.round(lines.reduce((total: number, l: string[]) => total + 100 * Number(l[at]), 0))
    }
    // Housing and groceries both ways, unsorted money that went out, three parts of the split, and the bill.
    const spent = 100 + 100 - 14_000 - 100 - 200 - 500 - 2600
    expect([shown.total, await file('spending'), -(totals.fixed + totals.flexible + totals.unsorted), -(await home.lea.get('/tags')).body[0].total]).toEqual([spent, spent, spent, spent])
    const came = await list('type=income&month=2026-09')
    expect([await file('income'), totals.income]).toEqual([came.total, came.total])
  })
  it('refuses what it cannot read', async () => {
    for (const bad of ['type=x', 'from=2026-13-01', 'min=-5', 'account=x', 'sort=x']) expect([bad, (await home.lea.get(`/transactions?${bad}`)).status]).toEqual([bad, 400])
  })
})
