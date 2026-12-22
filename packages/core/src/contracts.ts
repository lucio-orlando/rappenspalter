import { addDays, addMonths, daysBetween, type PlainDate } from './dates.js'
import { LATE_AFTER_DAYS } from './recurring.js'

export const DELIVERY_DAYS = 7
export const REMINDERS = [7, 30, 60] as const

export interface ContractTerms {
  endDate: PlainDate
  noticeValue: number
  noticeUnit: 'days' | 'months'
}

export function cancelBy({ endDate, noticeValue, noticeUnit }: ContractTerms): PlainDate {
  const notice = noticeUnit === 'months' ? addMonths(endDate, -noticeValue) : addDays(endDate, -noticeValue)
  return addDays(notice, -DELIVERY_DAYS)
}

export type ContractState =
  /** Not cancelled. `reminder` is the tightest of 60, 30, and 7 days that applies. */
  | { state: 'open'; cancelBy: PlainDate; daysLeft: number; reminder: 60 | 30 | 7 | null }
  | { state: 'too-late'; cancelBy: PlainDate }
  /** Cancelled, but we have not yet seen that the money stopped. */
  | { state: 'waiting'; expected: PlainDate | null }
  | { state: 'still-charged'; date: PlainDate }
  | { state: 'ended' }

export function contractState(
  contract: ContractTerms & { cancelledOn: PlainDate | null },
  today: PlainDate,
  payments: { dates: readonly PlainDate[]; nextDate: (after: PlainDate) => PlainDate; dataThrough: PlainDate } | null,
): ContractState {
  if (!contract.cancelledOn) {
    const deadline = cancelBy(contract)
    const daysLeft = daysBetween(today, deadline)
    if (daysLeft < 0) return { state: 'too-late', cancelBy: deadline }
    return { state: 'open', cancelBy: deadline, daysLeft, reminder: REMINDERS.find((r) => daysLeft <= r) ?? null }
  }
  if (!payments) return { state: 'waiting', expected: null }
  const charged = payments.dates.find((d) => d > contract.endDate)
  if (charged) return { state: 'still-charged', date: charged }
  const expected = payments.nextDate(contract.endDate)
  return payments.dataThrough > addDays(expected, LATE_AFTER_DAYS) ? { state: 'ended' } : { state: 'waiting', expected }
}
