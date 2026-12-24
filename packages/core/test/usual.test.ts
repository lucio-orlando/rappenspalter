import { describe, expect, it } from 'vitest'
import { type LedgerRow, monthsBefore, suggest, usualOf, whatChanged } from '../src/index.js'

const FOOD = { id: 'food', key: 'food', name: 'Food', kind: 'FLEXIBLE' as const }
const row = (date: string, amount: number): LedgerRow => ({ id: date, date, amount: -amount, kind: 'NORMAL', accountId: 'a', merchantId: 'm', merchantName: 'Migros', isMissingCard: false, doubleAnswer: null, paidFor: null, splits: [{ categoryId: 'food', amount: -amount }] })
// Always 100 francs. The files of May, July and August are missing.
const months = ['2026-03', '2026-04', '2026-06', '2026-09', '2026-10', '2026-11']
const rows = months.map((m) => row(`${m}-05`, 10000))

describe('what is usual', () => {
  it('is the middle of the months before, from three on', () => {
    expect([usualOf([100, 300, 200]), usualOf([100, 300]), usualOf([])]).toEqual([200, null, null])
  })
  it('leaves out a month without a file, which is not a month without spending', () => {
    expect(monthsBefore(rows, '2026-11')).toEqual(['2026-06', '2026-09', '2026-10'])
    expect(whatChanged(rows, [FOOD], '2026-11')).toEqual([])
    const more = [...rows, row('2026-11-20', 6000)]
    expect(whatChanged(more, [FOOD], '2026-11')).toMatchObject([{ usual: 10000, difference: 6000 }])
    const input = { series: [], unlovedMerchantIds: new Set<string>(), merchantVerdicts: new Map(), categoryVerdicts: new Map(), declined: [], busyCategoryIds: new Set<string>(), lastCompleteMonth: '2026-11', today: '2026-12-10' }
    expect(suggest({ ...input, rows, categories: [FOOD] })).toEqual([])
    expect(suggest({ ...input, rows: more, categories: [FOOD] })).toMatchObject([{ type: 'category-up', usual: 10000 }])
  })
  it('does not count a month in which there are only transfers', () => {
    expect(monthsBefore([...rows, { ...row('2026-08-01', 5), kind: 'TRANSFER' }], '2026-11')).toEqual(['2026-06', '2026-09', '2026-10'])
  })
})
