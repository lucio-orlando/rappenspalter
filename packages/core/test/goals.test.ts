import { describe, expect, it } from 'vitest'
import { forecast, type ForecastDto, type GoalDto, goalOutlooks, predict, shiftMonth } from '../src/index.js'

const from = '2027-01'
/** The n-th month of the forecast, from 1. */
const month = (n: number) => shiftMonth(from, n - 1)
const goal = (id: string, at: number, amount = 300_000, saved = 0): GoalDto => ({ id, name: id, amount, saved, month: month(at) })
const keeping = (kept: number) => forecast({ from, salaries: [], otherIncome: 500_000, spending: 500_000 - kept, bills: [], balance: 0 })
const one = (g: GoalDto, f = keeping(60_000)) => goalOutlooks([g], from, f).get(g.id)

describe('savings goals', () => {
  it('says what a goal needs per month, counting both ends, and that it works out', () => {
    expect(one(goal('a', 6))).toEqual({ state: 'open', perMonth: 50_000, verdict: { enough: true } })
    // Rounded up, so that the last month is not short.
    expect(one(goal('a', 7))).toMatchObject({ perMonth: 42_858 })
  })

  it('lets the earlier goal take what is left over first, whatever the order they come in', () => {
    const found = goalOutlooks([goal('later', 7), goal('first', 6)], from, keeping(60_000))
    expect(found.get('first')).toMatchObject({ verdict: { enough: true } })
    expect(found.get('later')).toEqual({ state: 'open', perMonth: 42_858, verdict: { enough: false, readyBy: month(10) } })
  })

  it('takes two goals of the same month as they are listed', () => {
    const found = goalOutlooks([goal('x', 6), goal('y', 6)], from, keeping(60_000))
    expect([found.get('x'), found.get('y')].map((o) => o?.state === 'open' && o.verdict?.enough)).toEqual([true, false])
  })

  it('never gets there when nothing is left over, or ten years are not enough', () => {
    for (const kept of [0, -10_000, 2_000]) expect(one(goal('a', 6), keeping(kept))).toMatchObject({ verdict: { enough: false, readyBy: null } })
    expect(one(goal('a', 6), keeping(2_500))).toMatchObject({ verdict: { readyBy: month(120) } })
  })

  it('repeats the twelve months for what is further away', () => {
    expect(one(goal('a', 18, 1_080_000))).toEqual({ state: 'open', perMonth: 60_000, verdict: { enough: true } })
    expect(one(goal('a', 18, 1_080_001))).toMatchObject({ verdict: { enough: false, readyBy: month(19) } })
    // A December with a second salary comes round again.
    const yearly = forecast({ from, salaries: [{ amount: 100_000, payments: 13 }], otherIncome: 0, spending: 100_000, bills: [], balance: 0 })
    expect(one(goal('a', 24, 200_000), yearly)).toMatchObject({ verdict: { enough: true } })
    expect(one(goal('a', 23, 200_000), yearly)).toMatchObject({ verdict: { enough: false, readyBy: month(24) } })
  })

  it('never names a month before the wanted one, also when more was left over earlier', () => {
    // Much comes in December and goes again in the months after.
    const uneven = forecast({ from, salaries: [{ amount: 600_000, payments: 13 }], otherIncome: 0, spending: 650_000, bills: [], balance: 0 })
    expect(uneven.kept).toBe(0)
    const rich = { ...uneven, months: uneven.months.map((m) => ({ ...m, kept: m.kept + 10_000 })) }
    // It would do in the first December, but not by the February after it.
    expect(one(goal('a', 12, 100_000), rich)).toMatchObject({ verdict: { enough: true } })
    expect(one(goal('a', 14, 100_000), rich)).toEqual({ state: 'open', perMonth: 7_143, verdict: { enough: false, readyBy: month(24) } })
  })

  it('gives no verdict without a forecast', () => {
    expect(goalOutlooks([goal('a', 6)], from, null).get('a')).toEqual({ state: 'open', perMonth: 50_000, verdict: null })
  })

  it('knows what is reached and what has no whole month left, and keeps both out of the others way', () => {
    const goals = [goal('done', 3, 300_000, 300_000), goal('more', 3, 300_000, 400_000), goal('now', 0, 300_000, 100_000), goal('old', -5), goal('open', 6, 360_000)]
    const found = goalOutlooks(goals, from, keeping(60_000))
    expect(found.get('done')).toEqual({ state: 'reached' })
    expect(found.get('more')).toEqual({ state: 'reached' })
    expect(found.get('now')).toEqual({ state: 'past', missing: 200_000 })
    expect(found.get('old')).toEqual({ state: 'past', missing: 300_000 })
    expect(found.get('open')).toMatchObject({ verdict: { enough: true } })
  })
})

const data: ForecastDto = {
  from, otherIncome: null, spending: null, balance: null, balanceDate: null, bills: [{ month: month(3), name: 'Tax', amount: 50_000 }],
  people: [{ id: 'l', name: 'Lea', salary: null, payments: 12, sources: [] }, { id: 'm', name: 'Marco', salary: null, payments: 13, sources: [] }],
  usual: { income: 800_000, spending: 700_000, months: 6 },
}

describe('the forecast from what is entered', () => {
  it('takes the imports where nothing is entered', () => {
    expect(predict(data)).toMatchObject({ income: 9_600_000, spending: 8_450_000, kept: 1_150_000, end: 1_150_000 })
  })

  it('takes an entered income instead of the imported one, never both', () => {
    const typed = { ...data, people: [{ id: 'l', salary: 500_000, payments: 13 as const }, { id: 'm', salary: null, payments: 12 as const }], otherIncome: null, spending: 400_000, balance: 100_000 }
    expect(predict(data, typed)).toMatchObject({ income: 6_500_000, spending: 4_850_000, end: 1_750_000 })
    expect(predict(data, { ...data, otherIncome: 20_000 })).toMatchObject({ income: 240_000 })
  })

  it('says nothing without an income or without spending', () => {
    const usual = (patch: object) => predict({ ...data, usual: { ...data.usual, ...patch } })
    expect(usual({ income: null })).toBeNull()
    expect(usual({ spending: null })).toBeNull()
  })
})
