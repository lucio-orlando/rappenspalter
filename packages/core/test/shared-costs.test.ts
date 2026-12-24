import { describe, expect, it } from 'vitest'
import { type CategoryKind, type LedgerRow, sharedCosts, type ShareRuleInfo } from '../src/index.js'

const category = (id: string, kind: CategoryKind, eachOwn = false) => ({ id, key: id, name: id, kind, eachOwn })
const categories = [category('food', 'FLEXIBLE'), category('rent', 'FIXED'), category('clothes', 'FLEXIBLE', true), category('pay', 'INCOME'), category('etf', 'INVESTED')]
const ownerOf = new Map([['lea', 'L'], ['marco', 'M'], ['joint', null]])

let next = 0
const row = (accountId: string, amount: number, more: Partial<LedgerRow> & { category?: string | null } = {}): LedgerRow => {
  const { category: categoryId = 'food', ...rest } = more
  return {
    id: `r${next++}`, date: '2026-05-10', amount, kind: 'NORMAL', accountId, merchantId: null, merchantName: 'Shop', isMissingCard: false,
    doubleAnswer: null, paidFor: null, splits: [{ categoryId, amount }], ...rest,
  }
}
const half: ShareRuleInfo = { from: '2026-01-01', userId: 'L', permille: 500 }
const costs = (rows: LedgerRow[], more: { rules?: ShareRuleInfo[]; settlements?: { fromUserId: string; amount: number }[] } = {}) =>
  all(rows, more).rest
/** What the balance is made of always adds up to it. */
const all = (rows: LedgerRow[], more: Parameters<typeof costs>[1] = {}) => {
  const { owed, ...rest } = sharedCosts({ rows, categories, ownerOf, people: ['L', 'M'], rules: [half], settlements: [], ...more })
  const back = (more.settlements ?? []).reduce((sum, s) => sum + (s.fromUserId === 'M' ? s.amount : -s.amount), 0)
  expect(owed.shared + owed.only - back).toBe(rest.balance)
  return { owed, rest }
}

describe('who paid what', () => {
  it('shares half each: the one who paid less owes', () => {
    const rows = [row('lea', -10_000), row('marco', -4_000)]
    expect(costs(rows)).toEqual({ balance: 3_000, months: [{ month: '2026-05', paid: [10_000, 4_000], joint: 0 }] })
    // Seen from the other side it is the same number the other way.
    expect(sharedCosts({ rows, categories, ownerOf, people: ['M', 'L'], rules: [half], settlements: [] }).balance).toBe(-3_000)
  })

  it('says what comes from things for both, and what from things for the other one', () => {
    const rows = [row('lea', -10_001), row('marco', -4_000), row('lea', -700, { paidFor: 'PARTNER' }), row('marco', -200, { paidFor: 'PARTNER' })]
    expect(all(rows, { settlements: [{ fromUserId: 'M', amount: 1_000 }] })).toMatchObject({ owed: { shared: 3_001, only: 500 }, rest: { balance: 2_501 } })
  })

  it('shares by the stored part of one of them, the other has the rest', () => {
    const rows = [row('lea', -10_000), row('marco', -4_000)]
    expect(costs(rows, { rules: [{ ...half, permille: 600 }] }).balance).toBe(1_600)
    expect(costs(rows, { rules: [{ from: '2026-01-01', userId: 'M', permille: 400 }] }).balance).toBe(1_600)
  })

  it('rounds once at the end, half away from zero', () => {
    expect(costs([row('lea', -1), row('lea', -1), row('lea', -1)]).balance).toBe(2)
    expect(costs([row('marco', -1), row('marco', -1), row('marco', -1)]).balance).toBe(-2)
  })

  it('lets the row say who it was for', () => {
    expect(costs([row('lea', -5_000, { paidFor: 'PARTNER' })]).balance).toBe(5_000)
    expect(costs([row('marco', -5_000, { paidFor: 'PARTNER' })]).balance).toBe(-5_000)
    // Only for the one who paid: nobody owes, and it is not part of what was shared.
    expect(costs([row('lea', -5_000, { paidFor: 'OWNER' })])).toEqual({ balance: 0, months: [] })
    expect(costs([row('lea', -5_000, { paidFor: 'BOTH' })]).balance).toBe(2_500)
  })

  it('leaves out what each pays for themselves, unless the row says for both or for the other', () => {
    expect(costs([row('lea', -5_000, { category: 'clothes' })])).toEqual({ balance: 0, months: [] })
    expect(costs([row('lea', -5_000, { category: 'clothes', paidFor: 'BOTH' })]).balance).toBe(2_500)
    expect(costs([row('lea', -5_000, { category: 'clothes', paidFor: 'PARTNER' })]).balance).toBe(5_000)
  })

  it('counts a refund the other way', () => {
    expect(costs([row('lea', -10_000), row('lea', 2_000)])).toEqual({ balance: 4_000, months: [{ month: '2026-05', paid: [8_000, 0], joint: 0 }] })
  })

  it('counts unsorted money that went out, and of a split row only the spending', () => {
    expect(costs([row('lea', -1_000, { category: null }), row('lea', 1_000, { category: null })]).balance).toBe(500)
    const splits = [{ categoryId: 'food', amount: -3_000 }, { categoryId: 'clothes', amount: -2_000 }, { categoryId: 'etf', amount: -9_000 }]
    expect(costs([row('lea', -14_000, { splits })]).balance).toBe(1_500)
  })

  it('lets a split row say who it was for, for all of its spending', () => {
    const splits = [{ categoryId: 'food', amount: -3_000 }, { categoryId: 'clothes', amount: -2_000 }, { categoryId: 'etf', amount: -9_000 }]
    const split = (paidFor: LedgerRow['paidFor']) => costs([row('lea', -14_000, { splits, paidFor })])
    expect(split('BOTH')).toEqual({ balance: 2_500, months: [{ month: '2026-05', paid: [5_000, 0], joint: 0 }] })
    expect(split('PARTNER')).toEqual({ balance: 5_000, months: [{ month: '2026-05', paid: [5_000, 0], joint: 0 }] })
    expect(split('OWNER')).toEqual({ balance: 0, months: [] })
  })

  it('shows the joint account only as information', () => {
    expect(costs([row('joint', -8_000), row('joint', -200_000, { category: 'rent' })])).toEqual({ balance: 0, months: [{ month: '2026-05', paid: [0, 0], joint: 208_000 }] })
  })

  it('ignores income, investments, transfers and card bills that are covered', () => {
    const rows = [row('lea', 500_000, { category: 'pay' }), row('lea', -9_000, { category: 'etf' }), row('lea', -700, { kind: 'TRANSFER' }), row('lea', -800, { kind: 'CARD_BILL' })]
    expect(costs(rows)).toEqual({ balance: 0, months: [] })
    expect(costs([row('lea', -800, { isMissingCard: true, category: null })]).balance).toBe(400)
  })

  it('takes the rule of the day, and nothing before the first one', () => {
    const rules: ShareRuleInfo[] = [{ from: '2026-06-01', userId: 'L', permille: 800 }, { from: '2026-05-01', userId: 'L', permille: 500 }]
    const rows = [row('lea', -1_000, { date: '2026-04-30' }), row('lea', -1_000, { date: '2026-05-31' }), row('lea', -1_000, { date: '2026-06-01' })]
    expect(costs(rows, { rules })).toEqual({
      balance: 500 + 200,
      months: [{ month: '2026-05', paid: [1_000, 0], joint: 0 }, { month: '2026-06', paid: [1_000, 0], joint: 0 }],
    })
    expect(costs(rows, { rules: [] })).toEqual({ balance: 0, months: [] })
  })

  it('takes off what was settled, and a row imported later still counts', () => {
    const rows = [row('lea', -6_000)]
    const settlements = [{ fromUserId: 'M', amount: 3_000 }]
    expect(costs(rows, { settlements }).balance).toBe(0)
    expect(costs([...rows, row('lea', -2_000, { date: '2026-02-01' })], { settlements }).balance).toBe(1_000)
    // Money from the first to the second goes the other way.
    expect(costs(rows, { settlements: [{ fromUserId: 'L', amount: 1_000 }] }).balance).toBe(4_000)
  })
})
