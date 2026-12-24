import { describe, expect, it } from 'vitest'
import type { CategoryInfo, LedgerRow } from '../src/ledger.js'
import { yearChanges } from '../src/year.js'

const categories: CategoryInfo[] = [
  ...(['travel', 'groceries', 'gifts', 'a', 'b', 'c', 'd', 'e'] as const).map((id) => ({ id, key: id, name: id, kind: 'FLEXIBLE' as const })),
  { id: 'income', key: 'income', name: 'income', kind: 'INCOME' },
  { id: 'etf', key: 'etf', name: 'etf', kind: 'INVESTED' },
]
let next = 0
const row = (month: string, categoryId: string, francs: number): LedgerRow => ({
  id: String(next++), date: `${month}-10`, amount: -francs * 100, kind: 'NORMAL', accountId: 'x', merchantId: null, merchantName: 'x',
  isMissingCard: false, doubleAnswer: null, paidFor: null, splits: [{ categoryId, amount: -francs * 100 }],
})
/** Something small in every month, so that each of them has data. */
const months = (from: string, to: string) => {
  const all: LedgerRow[] = []
  for (let m = from; m <= to; m = m.endsWith('12') ? `${Number(m.slice(0, 4)) + 1}-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, '0')}`) all.push(row(m, 'groceries', 1))
  return all
}
const changes = (rows: LedgerRow[], from: string, to = '2026-11') => yearChanges([...months(from, to), ...rows], categories, '2026', from, to)

describe('what changed against the year before', () => {
  it('compares only months both years have, and needs three', () => {
    // October and November are all the two years have in common.
    expect(changes([row('2026-10', 'travel', 900)], '2025-10')).toBeNull()
    expect(changes([], '2026-01')).toBeNull()
    expect(changes([
      row('2025-09', 'travel', 100), row('2025-12', 'travel', 5000),
      row('2026-03', 'travel', 7000), row('2026-09', 'travel', 400),
    ], '2025-09')).toEqual({ months: 3, changes: [{ categoryId: 'travel', actual: 40_000, before: 10_000, difference: 30_000 }], unsorted: 0 })
  })

  it('says how much of the compared months is not sorted, in either year', () => {
    const open = (month: string, francs: number) => ({ ...row(month, 'x', francs), splits: [{ categoryId: null, amount: -francs * 100 }] })
    const rows = [open('2025-10', 30), open('2026-10', 50), open('2025-06', 700), open('2026-03', 900), open('2026-09', -20), { ...open('2026-11', 400), kind: 'TRANSFER' as const }]
    expect(changes(rows, '2025-09')?.unsorted).toBe(8_000)
  })

  it('leaves out a month without any row in one of the years', () => {
    const rows = [...months('2025-01', '2025-02'), ...months('2025-04', '2026-03')]
    expect(yearChanges(rows, categories, '2026', '2025-01', '2026-03')).toBeNull()
  })

  it('a category that is new or gone counts as nothing on the other side', () => {
    expect(changes([row('2026-02', 'gifts', 300), row('2025-03', 'travel', 200)], '2025-01')?.changes).toEqual([
      { categoryId: 'gifts', actual: 30_000, before: 0, difference: 30_000 },
      { categoryId: 'travel', actual: 0, before: 20_000, difference: -20_000 },
    ])
  })

  it('only spending from 100 francs on, the largest first, at most six', () => {
    const rows = [
      row('2026-01', 'travel', 99), row('2026-01', 'gifts', 100), row('2026-01', 'a', 700), row('2025-01', 'b', 600),
      row('2026-01', 'c', 500), row('2026-01', 'd', 400), row('2026-01', 'e', 300), row('2025-01', 'groceries', 200),
      row('2026-01', 'income', 9000), row('2026-01', 'etf', 9000),
    ]
    expect(changes(rows, '2025-01')?.changes.map((c) => [c.categoryId, c.difference / 100])).toEqual([
      ['a', 700], ['b', -600], ['c', 500], ['d', 400], ['e', 300], ['groceries', -200],
    ])
    expect(changes(rows.slice(0, 2), '2025-01')?.changes.map((c) => c.categoryId)).toEqual(['gifts'])
  })
})
