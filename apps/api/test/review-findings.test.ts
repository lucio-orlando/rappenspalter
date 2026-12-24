import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { guessMapping } from '@rappen/core'
import { emptyHousehold, type EmptyHousehold, IBAN, type Person, row, startWorld, type World } from './world.js'

// Bugs a review found, each as a story.
let world: World, home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { process.env['APP_TODAY'] = '2026-12-10'; home = await emptyHousehold(world) })

const rows = async (who: Person = home.lea) => (await who.get('/transactions')).body.rows as any[]
const find = async (amount: number) => (await rows()).find((r) => r.amount === amount)
const sort = async (ids: string[], key: string, scope: 'one' | 'always' = 'one') => home.lea.send('post', '/transactions/category', { ids, categoryId: await home.categoryId(key), scope })
const totals = async (month: string) => (await home.lea.get(`/overview/${month}`)).body.totals
const KEBAB = 'KEBAB X'
const spring = ['03', '04', '05', '06', '07', '08'].map((m) => row(`2026-${m}-20`, -40000, KEBAB))
const tryLess = async (more: ReturnType<typeof row>[]) => {
  await home.importCsv(home.lea, 'lea', [...spring, ...more])
  await sort((await rows()).map((r) => r.id), 'restaurants')
  process.env['APP_TODAY'] = '2026-09-05'
  expect((await home.lea.send('post', '/savings/experiments', { title: 'x', categoryId: await home.categoryId('restaurants'), watchedCategoryIds: [], suggestionKey: null })).status).toBeLessThan(300)
  return (await home.lea.get('/savings')).body.experiments[0].id as string
}

describe('a month that was imported in its first days', () => {
  beforeEach(async () => {
    await tryLess([row('2026-09-20', -39000, KEBAB), row('2026-10-20', -41000, KEBAB), row('2026-11-02', -1500, KEBAB)])
    await world.prisma.importBatch.updateMany({ data: { createdAt: new Date(2026, 10, 3, 9) } })
    process.env['APP_TODAY'] = '2026-12-01'
  })
  it('is not finished, proves nothing, and the next step is to import', async () => {
    const { inProgress, action } = (await home.lea.get('/overview/2026-11')).body
    expect({ inProgress, action }).toEqual({ inProgress: true, action: { type: 'import', month: '2026-11' } })
    const { measured, experiments } = (await home.lea.get('/savings')).body
    expect([measured, experiments[0].result.outcome]).toEqual([0, 'running'])
  })
  it('is finished once something is imported after its end, also when that brings nothing new', async () => {
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -1500, KEBAB)])
    expect((await home.lea.get('/overview/2026-11')).body.inProgress).toBe(false)
  })
  it('does not tell that the partner has imported a private account', async () => {
    await home.importCsv(home.marco, 'marco', [row('2026-10-02', -700, 'SECRET')])
    await world.prisma.transaction.updateMany({ where: { amount: -700 }, data: { visibility: 'HIDDEN' } })
    expect((await home.lea.get('/overview/2026-11')).body.inProgress).toBe(true)
  })
})

it('a month nobody imported proves no saving', async () => {
  await tryLess([row('2026-09-20', -39000, KEBAB), row('2026-11-20', -41000, KEBAB)])
  process.env['APP_TODAY'] = '2026-12-10'
  const { measured, experiments: [e] } = (await home.lea.get('/savings')).body
  expect([measured, e.result.outcome, e.result.monthsDone]).toEqual([0, 'running', 2])
  expect(e.result.points.map((p: any) => p.month)).not.toContain('2026-10')
})

it('an experiment that was stopped is no saving', async () => {
  const id = await tryLess(['09', '10', '11'].map((m) => row(`2026-${m}-20`, -10000, KEBAB)))
  await home.lea.send('post', `/savings/experiments/${id}/stop`)
  process.env['APP_TODAY'] = '2026-12-10'
  expect((await home.lea.get('/savings')).body.measured).toBe(0)
  expect((await home.lea.get('/years/2026')).body.proven).toBe(0)
})

describe('money in and money out with the same person', () => {
  const ANNA = 'TWINT ANNA KELLER'
  const answer = async (way: 'in' | 'out', key: string) => {
    const group = (await home.lea.get('/review')).body.groups.find((g: any) => g.key.endsWith(`|${way}`))
    return sort([group.rows[0].id], key, 'always')
  }
  beforeEach(() => home.importCsv(home.lea, 'lea', [row('2026-10-02', -5000, ANNA), row('2026-10-05', -7000, ANNA), row('2026-10-09', 3000, ANNA)]))
  it('are two answers, whichever comes first', async () => {
    await answer('out', 'restaurants')
    await sort([(await find(3000)).id], 'income', 'always')
    expect(await totals('2026-10')).toMatchObject({ income: 3000, flexible: 12000 })
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -7000, ANNA), row('2026-11-03', 2000, ANNA)])
    expect(await totals('2026-11')).toMatchObject({ income: 2000, flexible: 7000 })
  })
  it('stay two when the money in was answered first', async () => {
    await answer('in', 'income')
    expect(await totals('2026-10')).toMatchObject({ income: 3000, flexible: 0, unsorted: 12000 })
    await answer('out', 'restaurants')
    await home.importCsv(home.lea, 'lea', [row('2026-11-02', -7000, ANNA), row('2026-11-03', 2000, ANNA)])
    expect(await totals('2026-11')).toMatchObject({ income: 2000, flexible: 7000 })
    const rules = (await home.lea.get('/rules')).body
    expect(rules).toHaveLength(2)
    // Forgetting one keeps the other.
    const income = await home.categoryId('income')
    await home.lea.send('delete', `/rules/${rules.find((r: any) => r.categoryId === income).id}`)
    expect((await home.lea.get('/rules')).body).toHaveLength(1)
  })
  it('a refund still follows its shop', async () => {
    await answer('out', 'restaurants')
    expect(await totals('2026-10')).toMatchObject({ income: 0, flexible: 9000 })
  })
})

it('a payment sorted by hand never becomes a transfer by itself, but is asked about', async () => {
  await home.importCsv(home.lea, 'lea', [row('2026-11-02', -20000, 'HANS MEIER')])
  await sort([(await find(-20000)).id], 'gifts')
  await home.importCsv(home.marco, 'marco', [row('2026-11-05', 20000, 'ANNA HUBER')])
  expect(await home.spending('2026-11')).toBe(20000)
  expect((await home.lea.get('/review')).body.transfers.map((q: any) => q.row.amount)).toEqual([-20000])
})

it('an undo leaves alone what the partner did since', async () => {
  await home.importCamt([row('2026-11-02', -5000, 'BERGHAUS'), row('2026-11-03', -6000, 'BERGHAUS')])
  const [first, second] = [await find(-5000), await find(-6000)]
  const both = (await sort([first.id, second.id], 'restaurants')).body.undo
  const [a, b] = [await home.categoryId('restaurants'), await home.categoryId('travel')]
  await home.marco.send('put', `/transactions/${first.id}/splits`, [{ amount: -2000, categoryId: a }, { amount: -3000, categoryId: b }])
  expect((await home.lea.send('post', '/transactions/undo', both)).status).toBeLessThan(300)
  expect((await find(-5000)).splits).toHaveLength(2)
  expect((await find(-6000)).splits[0].categoryId).toBeNull()
  const late = (await sort([second.id], 'restaurants')).body.undo
  await home.marco.send('post', '/transactions/category', { ids: [second.id], categoryId: b, scope: 'one' })
  const refused = await home.lea.send('post', '/transactions/undo', late)
  expect([refused.status, refused.body.code]).toEqual([409, 'too-late-to-undo'])
})

describe('files', () => {
  const csv = 'Datum;Buchungstext;Belastung CHF;Gutschrift CHF;Transaktions-Nr\n02.11.2026;BERGHAUS;50.00;;TX1\n03.11.2026;STORNO BERGHAUS;-50.00;;TX2\n04.11.2026;LOHN;;1000.00;TX3\n'
  const upload = () => home.lea.upload('/imports', [['j.csv', csv]], [{ accountId: home.accounts['joint']!, mapping: guessMapping(csv, 'utf-8') }])
  it('a debit with a minus among debits without one is a reversal', async () => {
    await upload()
    expect((await rows()).map((r) => r.amount).sort((a, b) => a - b)).toEqual([-5000, 5000, 100000])
  })
  it('the same bookings from the other format are not counted twice, although the bank gives them other references', async () => {
    await upload()
    const again = await home.importCamt([row('2026-11-02', -5000, 'BERGHAUS', 'BANK-1'), row('2026-11-04', 100000, 'LOHN', 'BANK-3'), row('2026-11-04', 100000, 'LOHN', 'BANK-4')])
    expect(again.body.total).toMatchObject({ known: 2, fresh: 1 })
  })
  it('a second statement in one file was not seen before', async () => {
    const one = home.files.toCamt053(IBAN, [row('2026-11-02', -5000, 'BERGHAUS')]).toString()
    const two = home.files.toCamt053(IBAN, [row('2026-11-03', -6000, 'BERGHAUS')]).toString()
    const part = (text: string) => /<Stmt>[\s\S]*<\/Stmt>/.exec(text)![0]
    const both = one.replace(part(one), part(one) + part(two))
    const seen = async () => (await home.lea.upload('/imports', [['a.xml', both]])).body.files.map((f: any) => f.seenBefore)
    expect(await seen()).toEqual([false, false])
    expect(await seen()).toEqual([true, true])
  })
})
