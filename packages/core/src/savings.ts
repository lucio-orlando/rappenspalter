import { monthsUpTo, shiftMonth, type Month } from './dates.js'
import type { MonthlySpend } from './ledger.js'
import { median, sum } from './money.js'

export const BASELINE_MONTHS = 6
export const BASELINE_MINIMUM = 3
export const RUN_MONTHS = 3

export interface ExperimentInput {
  spend: MonthlySpend
  watched: { categoryId: string; spend: MonthlySpend }[]
  startMonth: Month
  excludedMonths: readonly Month[]
  /** First month with any data and the last complete one. */
  /** Months with data. One without a file is skipped: it would look like a month that cost nothing. */
  known: ReadonlySet<Month>
  lastCompleteMonth: Month
}

export interface ExperimentPoint {
  month: Month
  actual: number
  phase: 'before' | 'run'
  excluded: boolean
}

export interface ExperimentResult {
  baseline: number | null
  points: ExperimentPoint[]
  monthsDone: number
  monthsBelow: number
  /** Baseline minus actual, summed over the run. */
  gross: number
  /** What moved into watched categories instead. */
  shifted: number
  shiftedBy: { categoryId: string; amount: number }[]
  net: number
  /** 'sort-first': rows wait that would change it, see `unlessWaiting`. */
  outcome: 'too-early' | 'running' | 'proven' | 'not-proven' | 'sort-first'
}

/** A row that would move from one main category to another when it is sorted again. Null: from none. */
export interface WaitingRow {
  month: Month
  from: string | null
  to: string
}

function baselineOf(spend: MonthlySpend, input: ExperimentInput): number | null {
  const months = monthsUpTo(shiftMonth(input.startMonth, -1), BASELINE_MONTHS).filter(
    (m) => input.known.has(m) && !input.excludedMonths.includes(m),
  )
  return months.length < BASELINE_MINIMUM ? null : median(months.map((m) => spend.get(m) ?? 0))
}

/** The complete months that count for the run. An unusual month is skipped and the run gets one more. */
export function runMonths(startMonth: Month, excluded: readonly Month[], lastComplete: Month, known: ReadonlySet<Month>): Month[] {
  const months: Month[] = []
  for (let month = startMonth; month <= lastComplete && months.length < RUN_MONTHS; month = shiftMonth(month, 1)) {
    if (known.has(month) && !excluded.includes(month)) months.push(month)
  }
  return months
}

export function measureExperiment(input: ExperimentInput): ExperimentResult {
  const baseline = baselineOf(input.spend, input)
  const run = runMonths(input.startMonth, input.excludedMonths, input.lastCompleteMonth, input.known)
  const actual = (month: Month) => input.spend.get(month) ?? 0
  const lastShown = run.at(-1) ?? shiftMonth(input.startMonth, -1)
  const points: ExperimentPoint[] = []
  for (let month = shiftMonth(input.startMonth, -BASELINE_MONTHS); month <= lastShown; month = shiftMonth(month, 1)) {
    if (!input.known.has(month)) continue
    points.push({
      month,
      actual: actual(month),
      phase: month < input.startMonth ? 'before' : 'run',
      excluded: input.excludedMonths.includes(month),
    })
  }
  const empty = { points, monthsDone: run.length, monthsBelow: 0, gross: 0, shifted: 0, shiftedBy: [], net: 0 }
  if (baseline === null) return { ...empty, baseline, outcome: 'too-early' }

  const gross = sum(run.map((m) => baseline - actual(m)))
  const shiftedBy = input.watched.map(({ categoryId, spend }) => {
    const usual = baselineOf(spend, input) ?? 0
    return { categoryId, amount: sum(run.map((m) => Math.max(0, (spend.get(m) ?? 0) - usual))) }
  })
  const shifted = sum(shiftedBy.map((s) => s.amount))
  const net = gross - shifted
  const monthsBelow = run.filter((m) => actual(m) < baseline).length
  const finished = run.length === RUN_MONTHS
  return {
    baseline,
    points,
    monthsDone: run.length,
    monthsBelow,
    gross,
    shifted,
    shiftedBy,
    net,
    outcome: !finished ? 'running' : net > 0 && monthsBelow >= 2 ? 'proven' : 'not-proven',
  }
}

/**
 * While rows wait to be sorted again, the same shop can be in one category before the start and in another after it. Then
 * there is no verdict and no amount. Only months that are measured count.
 */
export function unlessWaiting(result: ExperimentResult, categoryIds: readonly string[], waiting: readonly WaitingRow[]): ExperimentResult {
  if (result.outcome === 'too-early') return result
  const months = new Set(result.points.filter((p) => !p.excluded).map((p) => p.month))
  const isWaiting = waiting.some((w) => months.has(w.month) && categoryIds.some((id) => id === w.from || id === w.to))
  return isWaiting ? { ...result, baseline: null, monthsBelow: 0, gross: 0, shifted: 0, shiftedBy: [], net: 0, outcome: 'sort-first' } : result
}

/** Whether months are still to come. */
export const isRunning = ({ stopped, result }: { stopped: boolean; result: ExperimentResult }): boolean =>
  !stopped && (result.outcome === 'too-early' || result.monthsDone < RUN_MONTHS)
