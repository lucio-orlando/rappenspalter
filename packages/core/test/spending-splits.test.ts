import { describe, expect, it } from 'vitest'
import { spendingSplits } from '../src/index.js'

const categories = new Map([['food', { kind: 'FLEXIBLE' }], ['rent', { kind: 'FIXED' }], ['pay', { kind: 'INCOME' }], ['etf', { kind: 'INVESTED' }]] as const)
const split = (amount: number, categoryId: string | null) => ({ amount, categoryId, source: 'manual' as never })

describe('the parts of a row that are spending', () => {
  it('takes fixed and flexible costs, also a refund, and unsorted money that went out', () => {
    const splits = [split(-500, 'food'), split(-300, 'rent'), split(200, 'food'), split(-100, null)]
    expect(spendingSplits({ type: 'normal', splits }, categories)).toEqual(splits)
  })
  it('leaves out income, what is invested, unsorted money that came in and a category nobody knows', () => {
    expect(spendingSplits({ type: 'normal', splits: [split(900, 'pay'), split(-400, 'etf'), split(100, null), split(-1, 'gone')] }, categories)).toEqual([])
  })
  it('counts a card bill without details, not a transfer or a covered bill', () => {
    const splits = [split(-100, null)]
    expect(spendingSplits({ type: 'missing-card', splits }, categories)).toEqual(splits)
    expect(spendingSplits({ type: 'transfer', splits }, categories)).toEqual([])
    expect(spendingSplits({ type: 'card-bill', splits }, categories)).toEqual([])
  })
})
