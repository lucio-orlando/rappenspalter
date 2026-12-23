import { describe, expect, it } from 'vitest'
import { tightLimits } from '../src/index.js'

const TODAY = '2026-12-10'
const one = (spent: number, month: string) => tightLimits([{ categoryId: 'a', limit: 100_000 }], new Map([['a', spent]]), month, TODAY)
const state = (spent: number, month: string) => one(spent, month)[0]?.state

describe('tight limits', () => {
  it('speaks up in the running month from 80 percent on', () => {
    expect(one(79_999, '2026-12')).toEqual([])
    expect(one(80_000, '2026-12')).toEqual([{ categoryId: 'a', limit: 100_000, spent: 80_000, state: 'tight' }])
    expect(state(100_000, '2026-12')).toBe('tight')
    expect(state(100_001, '2026-12')).toBe('over')
  })

  it('says only "over" about the month before, which is finished', () => {
    expect(state(90_000, '2026-11')).toBeUndefined()
    expect(state(100_000, '2026-11')).toBeUndefined()
    expect(state(100_001, '2026-11')).toBe('over')
  })

  it('leaves older months and the ones to come alone', () => {
    expect(one(200_000, '2026-10')).toEqual([])
    expect(one(200_000, '2027-01')).toEqual([])
  })

  it('counts January as following December', () => {
    expect(tightLimits([{ categoryId: 'a', limit: 100 }], new Map([['a', 101]]), '2026-12', '2027-01-05')).toHaveLength(1)
  })

  it('is quiet when more came back than went out, or nothing was spent', () => {
    expect(one(-5_000, '2026-12')).toEqual([])
    expect(tightLimits([{ categoryId: 'a', limit: 1 }], new Map(), '2026-12', TODAY)).toEqual([])
  })

  it('puts the one furthest over first', () => {
    const limits = [{ categoryId: 'close', limit: 100_000 }, { categoryId: 'little', limit: 1_000 }, { categoryId: 'much', limit: 50_000 }]
    const spent = new Map([['close', 99_000], ['little', 3_000], ['much', 60_000]])
    expect(tightLimits(limits, spent, '2026-12', TODAY).map((l) => l.categoryId)).toEqual(['much', 'little', 'close'])
  })
})
