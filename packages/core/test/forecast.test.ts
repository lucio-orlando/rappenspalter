import { describe, expect, it } from 'vitest'
import { forecast, type ForecastInput, usualMonth } from '../src/index.js'

const input: ForecastInput = { from: '2026-10', salaries: [{ amount: 500000, payments: 13 }, { amount: 300000, payments: 12 }], otherIncome: 20000, spending: 700000, bills: [{ month: '2026-11', amount: 120000 }], balance: 1000000 }

describe('the next twelve months', () => {
  it('pay every salary each month, and the 13th in December', () => {
    const { months } = forecast(input)
    expect(months).toHaveLength(12)
    expect([months[0]!.month, months[11]!.month]).toEqual(['2026-10', '2027-09'])
    expect(months.map((m) => m.income)).toEqual([820000, 820000, 1320000, ...Array<number>(9).fill(820000)])
  })
  it('add irregular bills to the usual spending in the month they are due', () => {
    expect(forecast(input).months.slice(0, 3).map((m) => [m.spending, m.kept, m.balance])).toEqual([[700000, 120000, 1120000], [820000, 0, 1120000], [700000, 620000, 1740000]])
  })
  it('add up to a year, and to what is there at the end', () => {
    const result = forecast(input)
    expect(result.income - result.spending).toBe(result.kept)
    expect(result).toMatchObject({ income: 820000 * 12 + 500000, spending: 700000 * 12 + 120000, kept: 1820000, end: 2820000 })
  })
  it('can also go down', () => {
    expect(forecast({ ...input, salaries: [], balance: 0 }).months.at(-1)!.balance).toBeLessThan(0)
  })
})

describe('a usual month', () => {
  it('is the middle one, so that one strange month does not change it', () => {
    expect(usualMonth([400000, 420000, 990000, 410000, 430000])).toBe(420000)
  })
  it('looks at the last six only, and knows nothing without data', () => {
    expect([usualMonth([1, 1, 1, 1, 1, 1, 9, 9, 9, 9, 9, 9]), usualMonth([])]).toEqual([9, null])
  })
})
