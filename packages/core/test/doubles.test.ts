import { describe, expect, it } from 'vitest'
import { findDoubleCharges, type LedgerRow } from '../src/index.js'

let next = 0
const row = (date: string, amount: number, merchant = 'M', over: Partial<LedgerRow> = {}): LedgerRow => ({
  id: `r${next++}`, date, amount, kind: 'NORMAL', accountId: 'a', merchantId: merchant, merchantName: merchant, isMissingCard: false,
  doubleAnswer: null, paidFor: null, splits: [{ categoryId: null, amount }], ...over,
})
const found = (rows: LedgerRow[]) => findDoubleCharges(rows).map((d) => [d.first.date, d.second.date])

describe('double charges', () => {
  it('are the same shop and amount within three days, also on two accounts and across a new year', () => {
    expect(found([row('2026-12-30', -8900), row('2027-01-02', -8900, 'M', { accountId: 'b' })])).toEqual([['2026-12-30', '2027-01-02']])
    expect(found([row('2026-11-01', -8900), row('2026-11-05', -8900)])).toEqual([])
    expect(found([row('2026-11-01', -8900), row('2026-11-01', -8905)])).toEqual([])
    expect(found([row('2026-11-01', -8900), row('2026-11-01', -8900, 'Other')])).toEqual([])
  })
  it('finds a monthly bill that was paid twice', () => {
    expect(found(['09-08', '10-08', '11-08', '11-10'].map((d) => row(`2026-${d}`, -6990)))).toEqual([['2026-11-08', '2026-11-10']])
  })
  it('leaves small amounts, money coming in, and transfers alone', () => {
    const twice = (amount: number, over: Partial<LedgerRow> = {}) => found([row('2026-11-01', amount, 'M', over), row('2026-11-01', amount, 'M', over)])
    expect([twice(-1999), twice(8900), twice(-8900, { kind: 'TRANSFER' }), twice(-8900, { isMissingCard: true }), twice(-8900, { merchantId: null })]).toEqual([[], [], [], [], []])
  })
  it('does not ask again about a habit', () => {
    expect(found(['10-01', '10-01', '11-01', '11-01'].map((d) => row(`2026-${d}`, -4600)))).toEqual([['2026-10-01', '2026-10-01']])
    expect(found(['01', '02', '03', '04'].map((d) => row(`2026-11-${d}`, -2500)))).toEqual([['2026-11-01', '2026-11-02']])
  })
  it('lets a refund settle one charge, so a real double does not count as a habit', () => {
    const march = [row('2026-03-02', -5000), row('2026-03-03', -5000), row('2026-03-10', 5000)]
    expect(found([...march, row('2026-11-02', -5000), row('2026-11-03', -5000)])).toEqual([['2026-11-02', '2026-11-03']])
    const three = ['11-01', '11-01', '11-01'].map((d) => row(`2026-${d}`, -5000))
    expect(found([...three, row('2026-11-09', 5000)])).toHaveLength(1)
    expect(found([...three, row('2026-11-09', 5000), row('2026-11-09', 5000)])).toEqual([])
    // A monthly bill in between does not take the refund away from the pair.
    expect(found([row('2026-11-08', -5000), row('2026-11-10', -5000), row('2026-12-08', -5000), row('2026-12-20', 5000)])).toEqual([])
  })
  it('is settled by a refund or by an answer, and waits when somebody asked for the money', () => {
    const pair = [row('2026-11-01', -8900), row('2026-11-02', -8900)]
    expect(found([...pair, row('2026-11-20', 8900)])).toEqual([])
    expect(found([...pair, row('2026-10-20', 8900)])).toHaveLength(1)
    expect(found([pair[0]!, { ...pair[1]!, doubleAnswer: 'FINE' }])).toEqual([])
    expect(findDoubleCharges([pair[0]!, { ...pair[1]!, doubleAnswer: 'CLAIMED' }])[0]!.second.doubleAnswer).toBe('CLAIMED')
  })
})
