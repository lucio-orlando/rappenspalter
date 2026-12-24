import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, type Person, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const SHOP = 'VELO ZENTRUM AARAU'
const rows = async (who: Person = home.lea) => (await who.get('/transactions')).body.rows as any[]
const rules = async (who: Person = home.lea) => (await who.get('/rules')).body as any[]
const always = async (who: Person, id: string, key: string, more: object = {}) =>
  who.send('post', '/transactions/category', { ids: [id], categoryId: await home.categoryId(key), scope: 'always', ...more })
const change = async (who: Person, id: string, key: string) => who.send('put', `/rules/${id}`, { categoryId: await home.categoryId(key) })
const where = async (who: Person = home.lea) => Object.fromEntries((await rows(who)).map((r) => [r.date, r.splits[0].categoryId]))

/** One row sorted by hand, one that was here and followed, and one that came later. */
async function learnt() {
  await home.importCsv(home.lea, 'lea', [row('2026-10-05', -3000, SHOP), row('2026-10-06', -4000, SHOP)])
  await always(home.lea, (await rows()).find((r) => r.date === '2026-10-05').id, 'leisure')
  await home.importCsv(home.lea, 'lea', [row('2026-11-07', -5000, SHOP)])
  return (await rules())[0]
}

describe('what the app has learned', () => {
  it('says how many rows each shop has sorted, as far as the person can see them', async () => {
    expect(await learnt()).toMatchObject({ rows: 2, mine: true, merchantId: (await rows())[0].merchantId })
    await home.importCsv(home.marco, 'marco', [row('2026-11-08', -900, SHOP)])
    expect((await rules())[0].rows).toBe(3)
    const own = (await rows(home.marco)).find((r) => r.date === '2026-11-08')
    await home.marco.send('post', '/transactions/visibility', { ids: [own.id], visibility: 'HIDDEN' })
    expect((await rules())[0].rows).toBe(2)
    expect((await rules(home.marco))[0].rows).toBe(3)
  })
  it('can be changed: what it sorted moves along, what was picked by hand stays', async () => {
    const { id } = await learnt()
    const [leisure, transport] = [await home.categoryId('leisure'), await home.categoryId('transport')]
    const answer = await change(home.lea, id, 'transport')
    expect([answer.status, answer.body]).toEqual([200, { changed: 2 }])
    expect(await where()).toEqual({ '2026-10-05': leisure, '2026-10-06': transport, '2026-11-07': transport })
    await home.importCsv(home.lea, 'lea', [row('2026-11-20', -700, SHOP)])
    expect((await where())['2026-11-20']).toBe(transport)
    // The way back is the same way.
    await change(home.lea, id, 'leisure')
    expect(new Set(Object.values(await where()))).toEqual(new Set([leisure]))
  })
  it('taught twice, it is still one', async () => {
    await learnt()
    await always(home.lea, (await rows()).find((r) => r.date === '2026-10-05').id, 'leisure')
    const [rule, ...others] = await rules()
    expect([rule.rows, others]).toEqual([2, []])
    expect((await change(home.lea, rule.id, 'transport')).body).toEqual({ changed: 2 })
  })
  it('keeps what it sorted through an Undo', async () => {
    const { id } = await learnt()
    const one = (await rows()).find((r) => r.date === '2026-10-06')
    const undo = async (answer: { body: any }) => expect((await home.lea.send('post', '/transactions/undo', answer.body.undo)).status).toBe(204)
    await undo(await home.lea.send('post', '/transactions/category', { ids: [one.id], categoryId: await home.categoryId('gifts'), scope: 'one' }))
    await undo(await home.lea.send('post', '/transactions/visibility', { ids: [one.id], visibility: 'HIDDEN' }))
    // Teaching it again takes the rows over, and the way back gives them back.
    await undo(await always(home.lea, (await rows()).find((r) => r.date === '2026-10-05').id, 'gifts'))
    expect((await rules()).map((r) => [r.id, r.rows])).toEqual([[id, 2]])
    expect((await change(home.lea, id, 'transport')).body).toEqual({ changed: 2 })
    expect((await where())['2026-10-06']).toBe(await home.categoryId('transport'))
  })
  it('an Undo does not bring a forgotten rule back, nor one of somebody else', async () => {
    const { id } = await learnt()
    const one = (await rows()).find((r) => r.date === '2026-10-06')
    const { undo } = (await home.lea.send('post', '/transactions/category', { ids: [one.id], categoryId: await home.categoryId('gifts'), scope: 'one' })).body
    expect(undo.rows[0].splits[0].ruleId).toBe(id)
    await home.lea.send('delete', `/rules/${id}`)
    expect((await home.lea.send('post', '/transactions/undo', undo)).status).toBe(204)
    expect((await rows()).find((r) => r.id === one.id).splits[0]).toMatchObject({ source: 'RULE', categoryId: await home.categoryId('leisure') })

    const own = (await rows())[0]
    await home.lea.send('post', '/transactions/visibility', { ids: [own.id], visibility: 'HIDDEN' })
    await always(home.lea, own.id, 'gifts')
    const secret = (await rules())[0].id
    const again = (await home.marco.send('post', '/transactions/category', { ids: [one.id], categoryId: await home.categoryId('gifts'), scope: 'one' })).body.undo
    again.rows[0].splits[0] = { ...again.rows[0].splits[0], source: 'RULE', ruleId: secret }
    expect((await home.marco.send('post', '/transactions/undo', again)).status).toBe(204)
    expect(await world.prisma.split.count({ where: { ruleId: secret } })).toBe(0)
  })
  it('belongs to the one who taught it', async () => {
    const { id } = await learnt()
    expect((await change(home.marco, id, 'transport')).status).toBe(404)
    expect((await home.lea.send('put', `/rules/${id}`, { categoryId: id })).status).toBe(404)
    expect((await rules())[0].categoryId).toBe(await home.categoryId('leisure'))
  })
  it('a private one still leaves rows alone that both can see', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-10-05', -3000, SHOP), row('2026-10-06', -4000, SHOP)])
    const ids = (await rows()).map((r) => r.id)
    await home.lea.send('post', '/transactions/visibility', { ids, visibility: 'HIDDEN' })
    await always(home.lea, (await rows()).find((r) => r.date === '2026-10-05').id, 'gifts')
    await home.lea.send('post', '/transactions/visibility', { ids, visibility: 'SHARED' })
    const answer = await change(home.lea, (await rules())[0].id, 'transport')
    expect(answer.body).toEqual({ changed: 0 })
    expect((await where())['2026-10-06']).toBe(await home.categoryId('gifts'))
  })
  it('forgotten means forgotten, not back to what it was before', async () => {
    await learnt()
    await always(home.lea, (await rows()).find((r) => r.date === '2026-10-05').id, 'transport')
    const [rule, ...others] = await rules()
    expect(others).toEqual([])
    expect((await home.lea.send('delete', `/rules/${rule.id}`)).status).toBe(204)
    expect(await rules()).toEqual([])
  })
})
