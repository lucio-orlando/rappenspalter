import type { CategoryKind } from './categories.js'
import type { Month, PlainDate } from './dates.js'
import type { RowDto } from './dto.js'
import { monthOf } from './dates.js'

/** Who a row was for, seen from the owner of its account, so that it reads the same for both people. */
export type PaidFor = 'BOTH' | 'OWNER' | 'PARTNER'

/** One row as the calculations see it. */
export interface LedgerRow {
  id: string
  date: PlainDate
  amount: number
  kind: 'NORMAL' | 'TRANSFER' | 'CARD_BILL'
  accountId: string
  merchantId: string | null
  merchantName: string
  /** A card bill whose purchases were never imported. It still counts as spending. */
  isMissingCard: boolean
  /** What somebody said when asked whether this row was charged twice. */
  doubleAnswer: 'FINE' | 'CLAIMED' | null
  /** Null when nobody chose. */
  paidFor: PaidFor | null
  splits: { categoryId: string | null; amount: number }[]
}

export interface CategoryInfo {
  id: string
  key: string
  name: string
  kind: CategoryKind
}

/** Fixed and flexible costs. Income comes in, and what is invested is not gone. */
export const isSpending = ({ kind }: { kind: CategoryKind }): boolean => kind === 'FIXED' || kind === 'FLEXIBLE'

/**
 * The parts of a row as it is shown that are spending, as they count for a tag: fixed and flexible
 * costs, and unsorted money that went out. A card bill without details still counts, a covered one does not.
 */
export const spendingSplits = ({ type, splits }: Pick<RowDto, 'type' | 'splits'>, categories: ReadonlyMap<string, { kind: CategoryKind }>): RowDto['splits'] =>
  type === 'normal' || type === 'missing-card'
    ? splits.filter((s) => (s.categoryId ? isSpending(categories.get(s.categoryId) ?? { kind: 'INCOME' }) : s.amount < 0))
    : []

/** Transfers and covered card bills are neither income nor spending. */
export const counts = (row: LedgerRow): boolean => row.kind === 'NORMAL'

export type MonthlySpend = Map<Month, number>

/** Spending per category and month as positive numbers. Refunds lower it. */
export function spendByCategory(rows: readonly LedgerRow[]): Map<string, MonthlySpend> {
  const result = new Map<string, MonthlySpend>()
  for (const row of rows) {
    if (!counts(row)) continue
    const month = monthOf(row.date)
    for (const split of row.splits) {
      if (!split.categoryId) continue
      let months = result.get(split.categoryId)
      if (!months) result.set(split.categoryId, (months = new Map()))
      months.set(month, (months.get(month) ?? 0) - split.amount)
    }
  }
  return result
}
