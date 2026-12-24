import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

// The app of the tests lives in December 2026.
const trip = { name: 'Holiday in Italy', amount: 300000, saved: 90000, month: '2027-07' }
const list = async (who = home.lea) => (await who.get('/goals')).body

describe('savings goals', () => {
  it('are made, changed and deleted by either of the two', async () => {
    const made = await home.lea.send('post', '/goals', { ...trip, name: '  Holiday in Italy ' })
    expect(made.status).toBe(204)
    const [goal] = await list(home.marco)
    expect(goal).toEqual({ id: expect.any(String), ...trip })
    expect((await home.marco.send('put', `/goals/${goal.id}`, { ...trip, saved: 120000 })).status).toBe(204)
    expect((await list())[0]).toMatchObject({ saved: 120000 })
    expect((await home.marco.send('delete', `/goals/${goal.id}`)).status).toBe(200)
    expect(await list()).toEqual([])
  })

  it('come by month, then in the order they were made', async () => {
    for (const [name, month] of [['c', '2028-01'], ['a', '2027-03'], ['b', '2027-03']]) await home.lea.send('post', '/goals', { ...trip, name, month })
    expect((await list()).map((g: any) => g.name)).toEqual(['a', 'b', 'c'])
  })

  it('come back to their place when deleting is undone, and never further than fifty years away', async () => {
    for (const name of ['a', 'b', 'c']) await home.lea.send('post', '/goals', { ...trip, name })
    const [first] = await list()
    const { body } = await home.lea.send('delete', `/goals/${first.id}`)
    expect((await home.lea.send('post', '/goals', { ...trip, name: 'a', restore: true, ...body })).status).toBe(204)
    expect((await list()).map((g: any) => g.name)).toEqual(['a', 'b', 'c'])
    expect((await home.lea.send('post', '/goals', { ...trip, month: '2077-01', restore: true })).status).toBe(400)
    expect((await home.lea.send('put', `/goals/${(await list())[0].id}`, { ...trip, month: '2077-01', restore: true })).status).toBe(400)
  })

  it('refuses what cannot be, also a month that has passed or is more than fifty years away', async () => {
    const wrong = [
      { name: ' ' }, { name: 'x'.repeat(61) }, { amount: 0 }, { amount: 1.5 }, { amount: 2_000_000_001 }, { saved: -1 }, { saved: 2_000_000_001 },
      { month: '2027-13' }, { month: '2026-11' }, { month: '2077-01' }, { month: undefined },
    ]
    for (const bad of wrong) {
      const answer = await home.lea.send('post', '/goals', { ...trip, ...bad })
      expect([bad, answer.status, answer.body.code]).toEqual([bad, 400, 'invalid'])
    }
    for (const good of [{ name: 'x'.repeat(60), amount: 1, saved: 0, month: '2026-12' }, { amount: 2_000_000_000, saved: 2_000_000_000, month: '2076-12' }]) {
      expect((await home.lea.send('post', '/goals', { ...trip, ...good })).status).toBe(204)
    }
  })

  it('can still be changed when their month has passed, and put back as they were', async () => {
    await home.lea.send('post', '/goals', trip)
    const [{ id }] = await list()
    await world.prisma.savingsGoal.update({ where: { id }, data: { month: '2026-10' } })
    expect((await home.lea.send('put', `/goals/${id}`, { ...trip, month: '2026-10', saved: 100000 })).status).toBe(204)
    expect((await home.lea.send('put', `/goals/${id}`, { ...trip, month: '2026-09' })).status).toBe(400)
    expect((await home.lea.send('put', `/goals/${id}`, { ...trip, month: '2027-02' })).status).toBe(204)
    // Undo: the old month again, and a deleted goal comes back.
    expect((await home.lea.send('put', `/goals/${id}`, { ...trip, month: '2026-10', restore: true })).status).toBe(204)
    await home.lea.send('delete', `/goals/${id}`)
    expect((await home.lea.send('post', '/goals', { ...trip, month: '2026-10', restore: true })).status).toBe(204)
    expect(await list()).toMatchObject([{ month: '2026-10' }])
  })

  it('are nobody else’s', async () => {
    await home.lea.send('post', '/goals', trip)
    const [{ id }] = await list()
    const other = await world.prisma.household.create({ data: { name: 'Others' } })
    await world.prisma.user.create({ data: { householdId: other.id, name: 'Nina', email: 'nina@example.com', passwordHash: 'x' } })
    const nina = await world.as('nina@example.com')
    expect(await list(nina)).toEqual([])
    expect((await nina.send('put', `/goals/${id}`, trip)).status).toBe(404)
    expect((await nina.send('delete', `/goals/${id}`)).status).toBe(404)
    expect((await home.lea.send('put', '/goals/nonsense', trip)).status).toBe(404)
    expect(await list()).toHaveLength(1)
  })
})
