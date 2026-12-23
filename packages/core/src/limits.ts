import { type Month, monthOf, type PlainDate, shiftMonth } from './dates.js'

/** From this share of a limit on, a running month is worth a word. */
export const TIGHT_FROM = 0.8

export interface TightLimit {
  categoryId: string
  limit: number
  spent: number
  state: 'tight' | 'over'
}

/** Only this month and the one before: what is older was lived without the limit. The furthest over comes first. */
export function tightLimits(
  limits: readonly { categoryId: string; limit: number }[],
  spent: ReadonlyMap<string, number>,
  month: Month,
  today: PlainDate,
): TightLimit[] {
  const running = monthOf(today)
  if (month !== running && month !== shiftMonth(running, -1)) return []
  return limits
    .flatMap(({ categoryId, limit }): TightLimit[] => {
      const amount = spent.get(categoryId) ?? 0
      if (amount > limit) return [{ categoryId, limit, spent: amount, state: 'over' }]
      return month === running && amount >= limit * TIGHT_FROM ? [{ categoryId, limit, spent: amount, state: 'tight' }] : []
    })
    .sort((a, b) => b.spent - b.limit - (a.spent - a.limit))
}
