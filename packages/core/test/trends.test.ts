import { describe, expect, it } from 'vitest'
import { monthsUpTo } from '../src/dates.js'
import type { CategoryInfo, LedgerRow } from '../src/ledger.js'
import { categoryTrend, categoryTrends, trendChange } from '../src/trends.js'

const cat = (id: string, parentId: string | null = null, kind: CategoryInfo['kind'] = 'FLEXIBLE') => ({ id, key: id, name: id, kind, parentId })
const categories = [cat('food'), cat('market', 'food'), cat('travel'), cat('rent', null, 'FIXED'), cat('income', null, 'INCOME'), cat('etf', null, 'INVESTED')]
let next = 0
const row = (month: string, categoryId: string | null, francs: number, shop = 'Shop', more: Partial<LedgerRow> = {}): LedgerRow => ({
  id: String(next++), date: `${month}-10`, amount: -francs * 100, kind: 'NORMAL', accountId: 'x', merchantId: shop, merchantName: shop,
  isMissingCard: false, doubleAnswer: null, paidFor: null, splits: [{ categoryId, amount: -francs * 100 }], ...more,
})
const year = monthsUpTo('2026-11', 12)

describe('whether something goes up or down', () => {
  const all = new Set(year)
  const of = (amounts: number[]) => trendChange(new Map(year.map((m, i) => [m, (amounts[i] ?? 0) * 100])), all, '2026-11')
  it('compares the middle of the last three months with the middle of the six before', () => {
    expect(of([0, 0, 0, 100, 100, 100, 100, 100, 100, 160, 150, 900])).toEqual({ now: 16_000, before: 10_000, difference: 6_000, months: 6 })
  })
  it('one large bill is no trend, and neither is less than 40 francs or a tenth', () => {
    expect(of([0, 0, 0, 100, 100, 100, 100, 100, 100, 100, 100, 900])?.difference).toBe(0)
    expect(of([0, 0, 0, 100, 100, 100, 100, 100, 100, 139, 139, 139])?.difference).toBe(0)
    expect(of([0, 0, 0, 1000, 1000, 1000, 1000, 1000, 1000, 1090, 1090, 1090])?.difference).toBe(0)
  })
  it('the latest month has to agree, or two bills that came in the same quarter would be a trend', () => {
    expect(of([1716, 1380, 1380, 1716, 1380, 1380, 1380, 1380, 1380, 2540, 1715, 1380])?.difference).toBe(0)
    expect(of([400, 400, 400, 400, 400, 400, 400, 400, 400, 450, 300, 200])?.difference).toBe(-10_000)
  })
  it('needs three months before, and leaves out months without data', () => {
    const spend = new Map(year.map((m) => [m, 10_000]))
    expect(trendChange(spend, new Set(year.slice(-5)), '2026-11')).toBeNull()
    expect(trendChange(spend, new Set(year.slice(-6)), '2026-11')).toMatchObject({ difference: 0, months: 3 })
    // March is a missing file, not a month without spending.
    expect(trendChange(new Map([...spend, ['2026-08', 0]]), new Set(year.filter((m) => m !== '2026-08')), '2026-11')).toMatchObject({ before: 10_000, months: 6 })
  })
})

describe('all categories over time', () => {
  it('has an amount for every month, the largest first, only spending', () => {
    const rows = [row('2026-10', 'food', 50), row('2026-11', 'food', 30), row('2026-11', 'food', -10), row('2026-11', 'rent', 900), row('2026-11', 'income', -5000), row('2026-11', 'etf', 500),
      row('2026-09', 'travel', 70), row('2026-11', 'food', 400, 'x', { kind: 'TRANSFER' })]
    const got = categoryTrends(rows, categories.filter((c) => !c.parentId), ['2026-10', '2026-11'], new Set(['2026-09', '2026-10', '2026-11']), '2026-11')
    expect(got).toEqual([
      { categoryId: 'rent', amounts: [0, 90_000], change: null },
      { categoryId: 'food', amounts: [5_000, 2_000], change: null },
    ])
  })
})

describe('one category over time', () => {
  const rows = [
    row('2025-11', 'food', 80), row('2026-10', 'market', 50, 'Coop'), row('2026-11', 'food', 30, 'Migros'), row('2026-11', 'market', 20, 'Migros'), row('2026-11', 'market', -5, 'Migros'), row('2026-11', 'rent', 900, 'Migros'),
  ]
  const known = new Set(['2025-11', '2026-10', '2026-11'])
  const of = (id: string) => categoryTrend(rows, categories, id, ['2026-09', '2026-10', '2026-11'], known, '2026-11')
  it('adds up with its subcategories and its shops', () => {
    expect(of('food')).toEqual({
      categoryId: 'food', months: ['2026-09', '2026-10', '2026-11'], missing: ['2026-09'], amounts: [0, 5_000, 4_500], before: [null, null, 8_000], usual: 4_750, change: null,
      parts: [{ categoryId: 'market', amounts: [0, 5_000, 1_500] }, { categoryId: 'food', amounts: [0, 0, 3_000] }],
      shops: [{ merchantId: 'Coop', name: 'Coop', amounts: [0, 5_000, 0], count: 1 }, { merchantId: 'Migros', name: 'Migros', amounts: [0, 0, 4_500], count: 2 }], moreShops: 0,
    })
  })
  it('a subcategory stands for itself, and has no parts', () => {
    expect(of('market')).toMatchObject({ amounts: [0, 5_000, 1_500], parts: [] })
  })
  it('has no parts when nothing is in a subcategory, and shows eight shops', () => {
    const many = Array.from({ length: 11 }, (_, i) => row('2026-11', 'travel', 10 + i, `S${i}`))
    const got = categoryTrend(many, categories, 'travel', ['2026-11'], known, '2026-11')
    expect([got.parts, got.shops.length, got.shops[0]!.name, got.moreShops]).toEqual([[], 8, 'S10', 3])
  })
})
