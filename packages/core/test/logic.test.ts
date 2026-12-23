import { describe, expect, it } from 'vitest'
import {
  cancelBy, CATEGORIES, contractState, detectSeries, LIKELY_SHIFTS, PART_IDEAS, measureExperiment, monthTotals, pickPurchases, reserveFor, simulate, suggest,
  upcoming, verdict, whatChanged, monthsUpTo, addMonths, addDays, type CategoryInfo, type LedgerRow, type SimulationBase, type SuggestionInput,
} from '../src/index.js'

const categories: CategoryInfo[] = CATEGORIES.map((c) => ({ ...c, id: c.key }))
let next = 0
const row = (date: string, amount: number, merchant: string, categoryId: string | null, over: Partial<LedgerRow> = {}): LedgerRow => ({
  id: `r${next++}`, date, amount, kind: 'NORMAL', accountId: 'a', merchantId: merchant, merchantName: merchant, isMissingCard: false, doubleAnswer: null, paidFor: null,
  splits: [{ categoryId, amount }], ...over,
})
const through = (date: string) => new Map([['a', date]])
const paid = (dates: string[], amounts: number[] | number, merchant = 'M', category = 'subscriptions') =>
  dates.map((d, i) => row(d, -(Array.isArray(amounts) ? amounts[i]! : amounts), merchant, category))

describe('reserve', () => {
  it('gives CHF 390 a month and a CHF 420 start for the example in the brief', () => {
    const due = Array<number>(12).fill(0)
    due[1] = 120000; due[5] = 60000; due[11] = 288000
    expect(reserveFor(due)).toEqual({ monthly: 39000, startBalance: 42000 })
  })
  it('is never short in any month, and never negative', () => {
    for (let seed = 1; seed < 200; seed++) {
      const due = Array.from({ length: 12 }, (_, i) => ((seed * 7919 * (i + 3)) % 11 === 0 ? (seed * 104729 * (i + 1)) % 300000 : 0))
      const { monthly, startBalance } = reserveFor(due)
      let balance = startBalance
      for (const bill of due) { balance += monthly - bill; expect(balance).toBeGreaterThanOrEqual(0) }
    }
    expect(reserveFor(Array(12).fill(0))).toEqual({ monthly: 0, startBalance: 0 })
  })
})

describe('savings', () => {
  const months = (values: Record<string, number>) => new Map(Object.entries(values))
  const flat = (amount: number) => Object.fromEntries(monthsUpTo('2026-08', 6).map((m) => [m, amount]))
  const base = { startMonth: '2026-09', excludedMonths: [], firstMonth: '2026-01' }
  it('nets the takeaway example to CHF 200', () => {
    const result = measureExperiment({
      ...base, lastCompleteMonth: '2026-10',
      spend: months({ ...flat(41000), '2026-09': 27000, '2026-10': 27000 }),
      watched: [{ categoryId: 'groceries', spend: months({ ...flat(80000), '2026-09': 84000, '2026-10': 84000 }) }],
    })
    expect(result).toMatchObject({ baseline: 41000, gross: 28000, shifted: 8000, net: 20000, outcome: 'running', monthsDone: 2 })
  })
  const run = (actual: number[], watched: number[] = [0, 0, 0], excludedMonths: string[] = [], last = '2026-11') =>
    measureExperiment({
      ...base, excludedMonths, lastCompleteMonth: last,
      spend: months({ ...flat(41000), ...Object.fromEntries(actual.map((a, i) => [['2026-09', '2026-10', '2026-11', '2026-12'][i]!, a])) }),
      watched: [{ categoryId: 'g', spend: months({ ...flat(1000), ...Object.fromEntries(watched.map((a, i) => [['2026-09', '2026-10', '2026-11'][i]!, 1000 + a])) }) }],
    })
  it('is proven only with a positive net and two months below', () => {
    expect(run([30000, 30000, 42000]).outcome).toBe('proven')
    expect(run([10000, 42000, 42000]).outcome).toBe('not-proven')
    expect(run([40000, 40000, 40000], [5000, 0, 0]).outcome).toBe('not-proven')
  })
  it('does not reward a watched category for going down', () => {
    expect(run([40000, 40000, 40000], [-900, -900, -900])).toMatchObject({ shifted: 0, net: 3000 })
  })
  it('skips an unusual month and runs one longer', () => {
    expect(run([30000, 90000, 30000], [0, 0, 0], ['2026-10'])).toMatchObject({ monthsDone: 2, outcome: 'running' })
    expect(run([30000, 90000, 30000, 30000], [0, 0, 0], ['2026-10'], '2026-12')).toMatchObject({ monthsDone: 3, outcome: 'proven', net: 33000 })
  })
  it('needs three months for a baseline', () => {
    expect(measureExperiment({ ...base, firstMonth: '2026-07', lastCompleteMonth: '2026-11', spend: months({}), watched: [] })).toMatchObject({ baseline: null, outcome: 'too-early' })
  })
})

describe('recurring bills', () => {
  const monthly = (count: number, start = '2026-01-28') => Array.from({ length: count }, (_, i) => addMonths(start, i))
  it('finds monthly from three payments, not from two', () => {
    expect(detectSeries(paid(monthly(3), 1890), through('2026-04-01'))).toMatchObject([{ interval: 'monthly', amountKind: 'fixed', yearlyCost: 22680, possiblyEnded: false, nextDate: '2026-04-28' }])
    expect(detectSeries(paid(monthly(2), 1890), through('2026-04-01'))).toEqual([])
  })
  it.each([['quarterly', 90], ['half-yearly', 182], ['yearly', 365]])('finds %s from two', (interval, days) => {
    expect(detectSeries(paid(['2025-01-10', addDays('2025-01-10', days)], 5000), through('2026-02-01'))[0]).toMatchObject({ interval })
  })
  it('marks a price increase above 2 percent only', () => {
    expect(detectSeries(paid(monthly(5), [1890, 1890, 1890, 2090, 2090]), through('2026-06-01'))[0]!.priceIncrease).toMatchObject({ from: 1890, to: 2090, yearly: 2400, date: '2026-04-28' })
    expect(detectSeries(paid(monthly(4), [10000, 10200, 10200, 10200]), through('2026-05-01'))[0]!.priceIncrease).toBeNull()
    expect(detectSeries(paid(monthly(4), [2090, 2090, 1890, 1890]), through('2026-05-01'))[0]!.priceIncrease).toBeNull()
  })
  it('tells variable bills from noise', () => {
    expect(detectSeries(paid(monthly(5), [8000, 9500, 7200, 8800, 9100]), through('2026-06-01'))[0]).toMatchObject({ amountKind: 'variable', typicalAmount: 8800 })
    expect(detectSeries(paid(monthly(5), [1000, 9500, 200, 8800, 40000]), through('2026-06-01'))).toEqual([])
  })
  it('separates two bills from the same company', () => {
    const found = detectSeries([...paid(monthly(6), 5000), ...paid(['2025-06-15', '2026-06-15'], 90000)], through('2026-07-01'))
    expect(found.map((s) => s.interval).sort()).toEqual(['monthly', 'yearly'])
  })
  it('says possibly ended after seven days, by the data we have', () => {
    expect(detectSeries(paid(monthly(3), 1890), through('2026-05-05'))[0]!.possiblyEnded).toBe(false)
    expect(detectSeries(paid(monthly(3), 1890), through('2026-05-06'))[0]!.possiblyEnded).toBe(true)
  })
  it('projects the next payments', () => {
    expect(upcoming({ interval: 'quarterly', nextDate: '2026-12-31', typicalAmount: 1 }, monthsUpTo('2027-11', 12)).map((p) => p.date)).toEqual(['2026-12-31', '2027-03-31', '2027-06-30', '2027-09-30'])
  })
})

describe('contracts', () => {
  it('leaves a week for the letter', () => {
    expect(cancelBy({ endDate: '2026-09-30', noticeValue: 1, noticeUnit: 'months' })).toBe('2026-08-23')
    expect(cancelBy({ endDate: '2026-09-30', noticeValue: 90, noticeUnit: 'days' })).toBe('2026-06-25')
  })
  const terms = { endDate: '2026-09-30', noticeValue: 1, noticeUnit: 'months' as const }
  it('reminds at 60, 30, and 7 days', () => {
    const at = (today: string) => contractState({ ...terms, cancelledOn: null }, today, null)
    expect(at('2026-06-01')).toMatchObject({ state: 'open', reminder: null })
    expect(at('2026-06-24')).toMatchObject({ daysLeft: 60, reminder: 60 })
    expect(at('2026-07-24')).toMatchObject({ reminder: 30 })
    expect(at('2026-08-16')).toMatchObject({ reminder: 7 })
    expect(at('2026-08-24')).toMatchObject({ state: 'too-late' })
  })
  it('stays open until the money really stops', () => {
    const cancelled = { ...terms, cancelledOn: '2026-08-01' }
    const payments = (dates: string[], dataThrough: string) => ({ dates, dataThrough, nextDate: () => '2026-10-05' })
    expect(contractState(cancelled, '2026-11-01', payments(['2026-09-05'], '2026-10-12'))).toEqual({ state: 'waiting', expected: '2026-10-05' })
    expect(contractState(cancelled, '2026-11-01', payments(['2026-09-05'], '2026-10-13'))).toEqual({ state: 'ended' })
    expect(contractState(cancelled, '2026-11-01', payments(['2026-10-05'], '2026-10-31'))).toEqual({ state: 'still-charged', date: '2026-10-05' })
  })
})

describe('ratings', () => {
  const purchases = [
    ...Array.from({ length: 8 }, (_, i) => ({ id: `big${i}`, date: '2026-11-01', amount: 50000 - i, merchantId: `b${i}` })),
    ...Array.from({ length: 12 }, (_, i) => ({ id: `small${i}`, date: '2026-11-02', amount: 1500 + i, merchantId: `s${i % 3}` })),
    { id: 'tiny', date: '2026-11-02', amount: 999, merchantId: 's0' },
  ]
  it('picks ten: the five largest, three from frequent shops, two by chance', () => {
    const picked = pickPurchases(purchases, 42)
    expect(new Set(picked).size).toBe(10)
    expect(picked).toEqual(expect.arrayContaining(['big0', 'big1', 'big2', 'big3', 'big4']))
    expect(picked).not.toContain('tiny')
    expect(picked.filter((id) => id.startsWith('small')).length).toBeGreaterThanOrEqual(3)
    expect(pickPurchases(purchases, 42)).toEqual(picked)
    expect(pickPurchases(purchases, 43)).not.toEqual(picked)
  })
  it('copes with a quiet month', () => expect(pickPurchases(purchases.slice(0, 3), 1)).toHaveLength(3))
  it('gives a verdict only after four answers each', () => {
    expect(verdict([0, 0, 0], [0, 0, 0, 0])).toBeNull()
    expect(verdict([0, 1, 1, 1], [0, 0, 0, 1])).toBe('cut')
    expect(verdict([2, 2, 2, 1], [2, 2, 1, 2])).toBe('keep')
    expect(verdict([0, 0, 0, 0], [2, 2, 2, 2])).toBe('talk')
    expect(verdict([1, 1, 1, 1, 0], [0, 0, 0, 0, 0])).toBe('talk') // exactly 0.8 is not below 0.8
  })
})

describe('suggestions', () => {
  const rows = monthsUpTo('2026-11', 8).flatMap((m) => [
    row(`${m}-05`, m === '2026-11' ? -60000 : -30000, 'Shop', 'shopping'),
    row(`${m}-20`, -1500, 'Stream', 'subscriptions'),
    ...['01', '08', '15', '22'].map((d) => row(`${m}-${d}`, -1200, 'Snack', 'restaurants')),
  ])
  const input = (over: Partial<SuggestionInput> = {}): SuggestionInput => ({
    rows, categories, series: detectSeries(rows, through('2026-11-30')), unlovedMerchantIds: new Set(), merchantVerdicts: new Map(),
    categoryVerdicts: new Map(), declined: [], busyCategoryIds: new Set(), firstMonth: '2026-04', lastCompleteMonth: '2026-11', today: '2026-12-10', ...over,
  })
  it('explains itself with numbers, largest first', () => {
    const all = suggest(input({ unlovedMerchantIds: new Set(['Stream']), merchantVerdicts: new Map([['Snack', 'cut']]) }))
    expect(all.map((s) => [s.type, s.yearly])).toEqual([['category-up', 360000], ['small-purchases', 57600], ['unloved-subscription', 18000]])
    expect(all[0]).toMatchObject({ actual: 60000, usual: 30000 })
  })
  it('stays away for six months after a no', () => {
    const declined = [{ key: 'category:shopping', on: '2026-06-11' }]
    expect(suggest(input({ declined }))).toEqual([])
    expect(suggest(input({ declined, today: '2026-12-11' }))).toHaveLength(1)
  })
  it('never cuts what both love, nor a category already being tried', () => {
    expect(suggest(input({ categoryVerdicts: new Map([['shopping', 'keep']]) }))).toEqual([])
    expect(suggest(input({ busyCategoryIds: new Set(['shopping']) }))).toEqual([])
  })
})

it('proposes to watch only categories the start form can show', () => {
  const flexible = CATEGORIES.filter((c) => c.kind === 'FLEXIBLE').map((c) => c.key as string)
  for (const [from, to] of Object.entries(LIKELY_SHIFTS)) for (const key of to) expect([from, flexible.includes(key), key === from]).toEqual([from, true, false])
})

it('suggests subcategories the api would accept: short, and never twice in one place', () => {
  const ideas = Object.entries(PART_IDEAS)
  expect(PART_IDEAS.travel).toEqual(['Hotel', 'Flights', 'Eating out'])
  for (const [key, names] of ideas) {
    expect(CATEGORIES.map((c) => c.key as string)).toContain(key)
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length)
    for (const name of names) expect([name, name.trim() === name && name.length > 0 && name.length <= 40]).toEqual([name, true])
  }
})

describe('overview', () => {
  const months = monthsUpTo('2026-11', 7)
  const rows = [
    ...months.flatMap((m) => [row(`${m}-25`, 500000, 'Work', 'income'), row(`${m}-01`, -200000, 'Rent', 'housing'), row(`${m}-03`, -60000, 'Migros', 'groceries')]),
    row('2026-11-10', -40000, 'Sofa', 'household'),
    row('2026-11-12', 15000, 'Migros', 'groceries'),
    row('2026-11-13', -99900, 'To savings', null, { kind: 'TRANSFER' }),
    row('2026-11-14', -77700, 'Visa', null, { kind: 'CARD_BILL' }),
    row('2026-11-15', -1000, 'What', null),
  ]
  it('ignores transfers and covered card bills, and lets refunds lower spending', () => {
    expect(monthTotals(rows, categories, '2026-11', 5000)).toEqual({ month: '2026-11', income: 500000, fixed: 200000, flexible: 85000, unsorted: 1000, invested: 0, private: 5000, kept: 209000 })
  })
  it('says what changed and why', () => {
    expect(whatChanged(rows, categories, '2026-11', '2026-05')).toEqual([
      { categoryId: 'household', actual: 40000, usual: 0, difference: 40000, reason: { type: 'new-merchant', merchantName: 'Sofa', amount: 40000 } },
      { categoryId: 'groceries', actual: 45000, usual: 60000, difference: -15000, reason: { type: 'refund', merchantName: 'Migros', amount: 15000 } },
    ])
  })
})

describe('simulator', () => {
  const base: SimulationBase = {
    months: monthsUpTo('2026-11', 12).map((month, i) => ({
      month, income: { lea: i === 0 ? 1000000 : 500000 }, categories: { food: 100000, housing: 200000, tax: i === 5 ? 300000 : 0 }, bills: { rent: 200000 },
    })),
    bills: { rent: { categoryId: 'housing', payments: Object.fromEntries(monthsUpTo('2026-11', 12).map((m) => [m, 1])) } },
  }
  it('returns today when nothing changes', () => {
    expect(simulate(base, [], 0)).toMatchObject({ typicalMonth: 200000, worstMonth: { month: '2026-05', net: -100000 }, yearlyTotal: 2600000 })
  })
  it('applies every kind of change', () => {
    expect(simulate(base, [{ type: 'net-income', sourceId: 'lea', amount: 400000 }], 0)).toMatchObject({ typicalMonth: 100000, yearlyTotal: 2600000 - 1300000 })
    expect(simulate(base, [{ type: 'replace-bill', billId: 'rent', amount: 250000 }], 0).typicalMonth).toBe(150000)
    expect(simulate(base, [{ type: 'scale-category', categoryId: 'food', percent: 80 }], 0).typicalMonth).toBe(220000)
    expect(simulate(base, [{ type: 'add-monthly', label: '', amount: -5000 }], 0).typicalMonth).toBe(195000)
    expect(simulate(base, [{ type: 'add-once', label: '', amount: -9999900, monthIndex: 2 }], 0).worstMonth).toEqual({ month: '2026-02', net: -9799900 })
  })
  it('finds the lowest balance on the way and leaves its input alone', () => {
    const before = JSON.stringify(base)
    expect(simulate(base, [{ type: 'net-income', sourceId: 'lea', amount: 200000 }], 50000).lowestBalance).toMatchObject({ month: '2026-11' })
    expect(JSON.stringify(base)).toBe(before)
  })
})
