import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const idOf = async (amount: number, who: Person = home.lea) => (await who.get('/transactions')).body.rows.find((r: any) => r.amount === amount).id as string
const sortAs = async (key: string, amount: number, who: Person = home.lea) =>
  who.send('post', '/transactions/category', { ids: [await idOf(amount, who)], categoryId: await home.categoryId(key), scope: 'one' })
const tag = async (name = 'Italy 2027', who: Person = home.lea) => (await who.send('post', '/tags', { name })).body.id as string
const change = (id: string, add: string[], remove: string[] = [], who: Person = home.lea) => who.send('post', `/tags/${id}/rows`, { add, remove })
const tags = async (who: Person = home.lea) => (await who.get('/tags')).body
const candidates = async (id: string, from = '2026-07-01', to = '2026-07-20') => (await home.lea.get(`/tags/${id}/candidates?from=${from}&to=${to}`)).body
const amounts = (rows: { amount: number }[]) => rows.map((r) => r.amount).sort((a, b) => a - b)

describe('a tag', () => {
  it('a tag adds up rows of several categories', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -30000, 'ALBERGO ROMA'), row('2026-07-19', -8000, 'TRATTORIA NONNA'), row('2026-07-19', -100, 'KIOSK')])
    await sortAs('travel', -30000)
    await sortAs('restaurants', -8000)
    const made = await home.lea.send('post', '/tags', { name: '  Italy 2027 ' })
    expect(made.body).toEqual({ id: made.body.id, name: 'Italy 2027', count: 0, total: 0, firstDate: null, lastDate: null })
    const id = made.body.id as string
    const both = [await idOf(-30000), await idOf(-8000)]
    expect((await change(id, both)).status).toBe(204)
    // Adding twice changes nothing.
    expect((await change(id, both)).status).toBe(204)
    expect(await tags()).toEqual([{ id, name: 'Italy 2027', count: 2, total: 38000, firstDate: '2026-07-02', lastDate: '2026-07-19' }])

    const { body } = await home.lea.get(`/transactions?tag=${id}&type=spending`)
    expect([body.count, body.total]).toEqual([2, -38000])
    expect(body.parts).toEqual([{ categoryId: await home.categoryId('travel'), total: -30000 }, { categoryId: await home.categoryId('restaurants'), total: -8000 }])
    expect(body.rows.map((r: any) => r.tags)).toEqual([[id], [id]])
    expect((await home.lea.get(`/transactions?tag=${id}&category=${await home.categoryId('travel')}`)).body.count).toBe(1)
    const { text } = await home.lea.raw(`/transactions/export?tag=${id}`)
    expect(text.trim().split('\r\n')).toHaveLength(3)

    expect((await change(id, [], [both[0]!])).status).toBe(204)
    expect((await tags())[0]).toMatchObject({ count: 1, total: 8000, firstDate: '2026-07-19' })
  })

  it('a row lists its tags by name, and the list of tags has the latest first and the unused ones at the end', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -30000, 'ALBERGO ROMA'), row('2026-08-02', -8000, 'TRATTORIA NONNA')])
    const [unusedB, old, recent, unusedA] = [await tag('b later'), await tag('Zermatt'), await tag('Ascona'), await tag('a later')]
    await change(old, [await idOf(-30000)])
    await change(recent, [await idOf(-30000), await idOf(-8000)])
    expect((await tags()).map((t: any) => t.id)).toEqual([recent, old, unusedA, unusedB])
    expect((await home.lea.get(`/transactions/${await idOf(-30000)}`)).body.tags).toEqual([recent, old])
    // By name as people read it, not by the codes of the letters.
    const [lower, accent] = [await tag('bern'), await tag('Île')]
    await change(lower, [await idOf(-30000)])
    await change(accent, [await idOf(-30000)])
    expect((await home.lea.get(`/transactions/${await idOf(-30000)}`)).body.tags).toEqual([recent, lower, accent, old])
  })

  it('a period offers its spending, and ticks what is no fixed cost', async () => {
    await home.importCsv(home.lea, 'lea', [
      row('2026-06-30', -100, 'VORHER'), row('2026-07-01', -200, 'ERSTER TAG'), row('2026-07-01', -150000, 'VERMIETER'), row('2026-07-05', 500000, 'LOHN'),
      row('2026-07-05', -700, 'UEBERTRAG'), row('2026-07-20', -300, 'LETZTER TAG'), row('2026-07-21', -400, 'NACHHER'),
    ])
    await sortAs('housing', -150000)
    await home.lea.send('post', '/transactions/transfer', { ids: [await idOf(-700)] })
    const body = await candidates(await tag())
    expect(amounts(body.rows)).toEqual([-150000, -300, -200])
    expect(amounts(body.rows.filter((r: any) => body.suggested.includes(r.id)))).toEqual([-300, -200])
    expect(body.more).toBe(false)
  })

  it('ticks no part of a fixed cost either, nor a split with one', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-01', -9_000, 'STROMWERK'), row('2026-07-02', -5_000, 'GEMISCHTES'), row('2026-07-03', -300, 'KIOSK')])
    await sortAs('energy.electricity', -9_000)
    const [housing, gifts] = [await home.categoryId('housing'), await home.categoryId('gifts')]
    await home.lea.send('put', `/transactions/${await idOf(-5_000)}/splits`, [{ amount: -1_000, categoryId: housing }, { amount: -4_000, categoryId: gifts }])
    const body = await candidates(await tag())
    expect(amounts(body.rows)).toEqual([-9_000, -5_000, -300])
    expect(body.suggested).toEqual([await idOf(-300)])
  })

  it('says that a tag is gone when the partner deleted it before this change had its turn', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -30000, 'ALBERGO ROMA')])
    const id = await tag()
    const { TagsService } = await import('../src/tags/tags.service.js')
    const { id: userId } = await world.prisma.user.findUniqueOrThrow({ where: { email: 'lea@example.com' } })
    await home.marco.send('delete', `/tags/${id}`)
    // Past the guard, which saw it.
    const late = world.app.get(TagsService).setRows({ userId, householdId: home.householdId, language: 'en' }, id, { add: [await idOf(-30000)], remove: [] })
    await expect(late).rejects.toMatchObject({ code: 'not-found' })
  })

  it('offers no more than 500 and says so', async () => {
    await home.importCsv(home.lea, 'lea', Array.from({ length: 501 }, (_, i) => row('2026-07-02', -(i + 1), `LADEN ${i}`)))
    const body = await candidates(await tag())
    expect([body.rows.length, body.suggested.length, body.more]).toEqual([500, 500, true])
  })

  it('what is tagged is not offered again', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -30000, 'ALBERGO ROMA'), row('2026-07-03', -8000, 'TRATTORIA NONNA')])
    const id = await tag()
    await change(id, (await candidates(id)).suggested)
    expect((await candidates(id)).rows).toEqual([])
    // Another tag still gets them.
    expect((await candidates(await tag('Summer'))).rows).toHaveLength(2)
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -30000, 'ALBERGO ROMA'), row('2026-07-04', -500, 'GELATERIA')])
    expect(amounts((await candidates(id)).rows)).toEqual([-500])
    expect((await tags())[0]).toMatchObject({ count: 2 })
  })

  it('a refund lowers the total', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -10000, 'ALBERGO ROMA'), row('2026-07-09', 4000, 'ALBERGO ROMA')])
    await sortAs('travel', -10000)
    await sortAs('travel', 4000)
    const id = await tag()
    const body = await candidates(id)
    expect(amounts(body.rows)).toEqual([-10000, 4000])
    expect((await change(id, body.suggested)).status).toBe(204)
    expect((await tags())[0]).toMatchObject({ count: 2, total: 6000 })
  })

  it('income and transfers cannot be tagged', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -10000, 'ALBERGO ROMA'), row('2026-07-05', 500000, 'LOHN'), row('2026-07-06', -700, 'UEBERTRAG')])
    await home.lea.send('post', '/transactions/transfer', { ids: [await idOf(-700)] })
    const id = await tag()
    const good = await idOf(-10000)
    for (const bad of [await idOf(500000), await idOf(-700)]) {
      const answer = await change(id, [good, bad])
      expect([answer.status, answer.body]).toEqual([400, { code: 'invalid' }])
    }
    expect((await tags())[0]).toMatchObject({ count: 0 })
    expect(await world.prisma.transactionTag.count()).toBe(0)
    // Nor is anything taken away when a request is refused.
    await change(id, [good])
    expect((await change(id, [await idOf(500000)], [good])).status).toBe(400)
    expect(await world.prisma.transactionTag.count()).toBe(1)
  })

  it('two tags with the same name', async () => {
    await tag('Italy 2027')
    const other = await tag('Summer')
    for (const answer of [await home.marco.send('post', '/tags', { name: 'ITALY 2027' }), await home.lea.send('put', `/tags/${other}`, { name: 'italy 2027' })]) {
      expect([answer.status, answer.body]).toEqual([409, { code: 'name-taken' }])
    }
    expect((await home.marco.send('put', `/tags/${other}`, { name: 'SUMMER' })).status).toBe(204)
    expect((await tags()).map((t: any) => t.name)).toEqual(['Italy 2027', 'SUMMER'])
  })

  it('takes names of 1 to 40 characters, and requests that change something', async () => {
    const id = await tag('x'.repeat(40))
    const bad = [
      await home.lea.send('post', '/tags', { name: '   ' }),
      await home.lea.send('post', '/tags', { name: 'x'.repeat(41) }),
      await home.lea.send('put', `/tags/${id}`, { name: '' }),
      await change(id, []),
    ]
    expect(bad.map((a) => [a.status, a.body.code])).toEqual(bad.map(() => [400, 'invalid']))
  })

  it('deleting a tag leaves the rows', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -10000, 'ALBERGO ROMA')])
    const id = await tag()
    await change(id, [await idOf(-10000)])
    expect((await home.marco.send('delete', `/tags/${id}`)).status).toBe(204)
    expect(await tags()).toEqual([])
    expect((await home.lea.get('/transactions')).body.rows).toEqual([expect.objectContaining({ amount: -10000, tags: [] })])
  })

  it('goes with an import that is taken back, and with everything that is cleared', async () => {
    const { body } = await home.importCsv(home.lea, 'lea', [row('2026-07-02', -10000, 'ALBERGO ROMA')])
    const id = await tag()
    await change(id, [await idOf(-10000)])
    const file = body.files[0] as { batchId: string }
    expect((await home.lea.send('delete', `/imports/${file.batchId}`)).status).toBeLessThan(300)
    expect((await tags())[0]).toMatchObject({ count: 0 })
    expect(await world.prisma.transactionTag.count()).toBe(0)
    await home.importCsv(home.lea, 'lea', [row('2026-07-02', -10000, 'ALBERGO ROMA')])
    await change(id, [await idOf(-10000)])
    const { clearAll } = await import('../src/demo/seed.js')
    await clearAll(world.prisma)
    expect(await world.prisma.tag.count()).toBe(0)
  })

  it('private rows of the partner', async () => {
    await home.importCsv(home.marco, 'marco', [row('2026-07-02', -10000, 'ALBERGO ROMA'), row('2026-07-09', -5500, 'GOLDSCHMIEDE')])
    const id = await tag('Italy 2027', home.marco)
    const [shared, hidden] = [await idOf(-10000, home.marco), await idOf(-5500, home.marco)]
    await change(id, [shared, hidden], [], home.marco)
    await home.marco.send('post', '/transactions/visibility', { ids: [hidden], visibility: 'HIDDEN' })
    const urls = ['/tags', `/tags/${id}/candidates?from=2026-07-01&to=2026-07-31`, `/transactions?tag=${id}`, `/transactions?tag=${id}&type=spending`, `/transactions/export?tag=${id}`]
    const answers = async () => Promise.all(urls.map(async (url) => (await home.lea.raw(url)).text))

    expect((await tags())[0]).toMatchObject({ count: 1, total: 10000, lastDate: '2026-07-02' })
    expect((await tags(home.marco))[0]).toMatchObject({ count: 2, total: 15500, lastDate: '2026-07-09' })
    // As if the row did not exist, also next to ids that are fine.
    await home.importCsv(home.lea, 'lea', [row('2026-07-03', 500000, 'LOHN')])
    const own = await idOf(500000)
    for (const answer of [await change(id, [hidden]), await change(id, [], [hidden]), await change(id, [shared, own, hidden]), await change(id, [own], [hidden])]) {
      expect([answer.status, answer.body]).toEqual([404, { code: 'not-found' }])
    }
    expect(await world.prisma.transactionTag.count()).toBe(2)

    const before = await answers()
    await world.prisma.transaction.delete({ where: { id: hidden } })
    expect(await answers()).toEqual(before)
  })

  it('an invalid period', async () => {
    const id = await tag()
    for (const query of ['from=2026-07-02&to=2026-07-01', 'from=2026-07-02', 'from=2026-13-01&to=2026-12-31']) {
      const answer = await home.lea.get(`/tags/${id}/candidates?${query}`)
      expect([query, answer.status, answer.body]).toEqual([query, 400, { code: 'invalid' }])
    }
  })
})

describe('the demo household', () => {
  it('has a tag on a week in the mountains', async () => {
    const demo = await startWorld()
    const lea = await demo.as('lea@example.com')
    const [trip] = (await lea.get('/tags')).body
    expect(trip).toMatchObject({ name: 'Weekend in the mountains', count: 3, total: 156240 })
    await demo.stop()
  })
})
