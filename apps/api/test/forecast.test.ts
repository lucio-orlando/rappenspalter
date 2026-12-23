import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const get = async (who = home.lea) => (await who.get('/forecast')).body
const months = ['06', '07', '08', '09', '10', '11']
const plan = async (patch: object = {}) => {
  const { people } = await get()
  return { people: people.map((p: any) => ({ id: p.id, salary: p.name === 'lea' ? 540000 : null, payments: 13 })), otherIncome: 25000, spending: null, balance: 1200000, ...patch }
}

describe('looking ahead', () => {
  it('works before the first import', async () => {
    const body = await get()
    expect(body).toMatchObject({ from: '2027-01', otherIncome: null, spending: null, balance: null, balanceDate: null, usual: { income: null, spending: null, months: 0 }, bills: [] })
    expect(body.people.map((p: any) => [p.name, p.salary, p.payments, p.sources])).toEqual([['lea', null, 12, []], ['marco', null, 12, []]])
  })

  it('keeps what was entered, for both people, with the day of the balance', async () => {
    expect((await home.lea.send('put', '/forecast', await plan())).status).toBe(204)
    const body = await get(home.marco)
    expect(body).toMatchObject({ otherIncome: 25000, spending: null, balance: 1200000, balanceDate: '2026-12-10' })
    expect(body.people.map((p: any) => [p.name, p.salary, p.payments])).toEqual([['lea', 540000, 13], ['marco', null, 13]])
    await home.marco.send('put', '/forecast', await plan({ balance: null }))
    expect(await get()).toMatchObject({ balance: null, balanceDate: null })
  })

  it('knows a usual month and offers the salary it sees', async () => {
    await home.importCsv(home.lea, 'lea', months.flatMap((m, i) => [row(`2026-${m}-25`, 540000, 'LOHN MUSTER AG'), row(`2026-${m}-03`, -200000 - i * 1000, 'MIGROS AARAU')]))
    const body = await get()
    expect(body.usual).toEqual({ income: 540000, spending: 202500, months: 6 })
    const [lea, marco] = body.people
    expect(lea.sources).toEqual([{ name: expect.any(String), amount: 540000 }])
    // Paid into an account of Lea, so it is not Marco's.
    expect(marco.sources).toEqual([])
  })

  it('takes yearly bills out of the usual month and puts them where they are due', async () => {
    await home.importCsv(home.lea, 'lea', [
      ...['2024', '2025', '2026'].map((y) => row(`${y}-09-05`, -90000, 'STRASSENVERKEHRSAMT')),
      ...months.map((m) => row(`2026-${m}-03`, -100000, 'MIGROS AARAU')),
    ])
    const [series] = (await home.lea.get('/bills')).body.series.filter((s: any) => s.interval === 'yearly')
    expect((await get()).bills).toEqual([])
    expect((await home.lea.send('post', '/bills/decision', { key: series.key, decision: 'confirm' })).status).toBeLessThan(300)
    const body = await get()
    // No income in the imports is not an income of zero.
    expect(body.usual).toMatchObject({ income: null, spending: 100000 })
    expect(body.bills).toEqual([{ month: '2027-09', name: expect.any(String), amount: 90000 }])
  })

  it('refuses nonsense and people from elsewhere', async () => {
    const good = await plan()
    for (const bad of [{ otherIncome: -1 }, { spending: 1.5 }, { people: [] }, { people: [{ ...good.people[0], payments: 14 }] }, { people: [{ ...good.people[0], salary: -5 }] }]) {
      expect([bad, (await home.lea.send('put', '/forecast', { ...good, ...bad })).status]).toEqual([bad, 400])
    }
    expect((await home.lea.send('put', '/forecast', { ...good, people: [{ id: '00000000-0000-4000-8000-000000000000', salary: 1, payments: 12 }] })).status).toBe(404)
  })
})
