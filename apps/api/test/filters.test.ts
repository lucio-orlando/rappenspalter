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
  it('refuses what it cannot read', async () => {
    for (const bad of ['type=x', 'from=2026-13-01', 'min=-5', 'account=x', 'sort=x']) expect([bad, (await home.lea.get(`/transactions?${bad}`)).status]).toEqual([bad, 400])
  })
})
