import type { PlainDate } from './dates.js'
import { seededRandom, shuffled } from './random.js'

export const RATING_COUNT = 10
export const RATING_MINIMUM_AMOUNT = 1000

export interface Purchase {
  id: string
  date: PlainDate
  /** Positive Rappen. */
  amount: number
  merchantId: string | null
}

/** 5 largest, 3 from shops visited often, 2 by seeded chance. Never the same purchase twice. */
export function pickPurchases(purchases: readonly Purchase[], seed: number): string[] {
  const pool = purchases
    .filter((p) => p.amount >= RATING_MINIMUM_AMOUNT)
    .sort((a, b) => b.amount - a.amount || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
  const random = seededRandom(seed)
  const picked: string[] = []
  const take = (items: readonly Purchase[], count: number) => {
    for (const item of items) {
      if (count === 0) return
      if (picked.includes(item.id)) continue
      picked.push(item.id)
      count--
    }
  }
  take(pool, 5)

  const visits = new Map<string, number>()
  for (const p of pool) if (p.merchantId) visits.set(p.merchantId, (visits.get(p.merchantId) ?? 0) + 1)
  const frequent = [...visits].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  let fromFrequent = 0
  for (const [merchantId] of frequent) {
    if (fromFrequent === 3) break
    const open = pool.filter((p) => p.merchantId === merchantId && !picked.includes(p.id))
    if (open.length === 0) continue
    picked.push(open[Math.floor(random() * open.length)]!.id)
    fromFrequent++
  }
  take(shuffled(pool, random), Math.max(0, RATING_COUNT - picked.length))
  return shuffled(picked, random)
}

export type Verdict = 'cut' | 'keep' | 'talk'

/** Scores: 2 yes, 1 meh, 0 no. Below four answers from either person there is no verdict yet. */
export function verdict(first: readonly number[], second: readonly number[]): Verdict | null {
  if (first.length < 4 || second.length < 4) return null
  const total = (scores: readonly number[]) => scores.reduce((a, b) => a + b, 0)
  const below = (scores: readonly number[]) => total(scores) * 10 < scores.length * 8
  const above = (scores: readonly number[]) => total(scores) * 10 > scores.length * 14
  if (below(first) && below(second)) return 'cut'
  if (above(first) && above(second)) return 'keep'
  return 'talk'
}
