import { type Month, monthsBetween, shiftMonth } from './dates.js'
import type { GoalDto } from './dto.js'
import type { Forecast } from './forecast.js'

export type GoalOutlook =
  | { state: 'reached' }
  /** Its month leaves no whole month to put something aside. */
  | { state: 'past'; missing: number }
  | { state: 'open'; perMonth: number; verdict: null | { enough: true } | { enough: false; readyBy: Month | null } }

/** Ten years. What takes longer is not promised. */
const FAR = 120

/** Every goal on its own, except that what is left over can only be used once: the earliest goal takes it first. */
export function goalOutlooks(goals: readonly GoalDto[], from: Month, forecast: Forecast | null): Map<string, GoalOutlook> {
  const kept = forecast?.months.map((m) => m.kept) ?? []
  /** What is left over in the first `count` months. After the twelve of the forecast they repeat. */
  const left = (count: number) => Array.from({ length: count }, (_, i) => kept[i % kept.length]!).reduce((a, b) => a + b, 0)
  const found = new Map<string, GoalOutlook>()
  let needed = 0
  for (const goal of [...goals].sort((a, b) => a.month.localeCompare(b.month))) {
    const missing = goal.amount - goal.saved
    const months = monthsBetween(from, goal.month) + 1
    if (missing <= 0) found.set(goal.id, { state: 'reached' })
    else if (months <= 0) found.set(goal.id, { state: 'past', missing })
    else {
      needed += missing
      let verdict: Extract<GoalOutlook, { state: 'open' }>['verdict'] = null
      if (forecast) {
        verdict = { enough: true }
        if (left(months) < needed) {
          // Only months after the wanted one: an earlier one with more left over is no answer to "by when".
          let at = months + 1
          while (at <= FAR && left(at) < needed) at++
          verdict = { enough: false, readyBy: at <= FAR ? shiftMonth(from, at - 1) : null }
        }
      }
      found.set(goal.id, { state: 'open', perMonth: Math.ceil(missing / months), verdict })
    }
  }
  return found
}
