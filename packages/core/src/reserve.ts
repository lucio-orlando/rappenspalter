import { sum } from './money.js'

export interface Reserve {
  /** Put this aside every month. */
  monthly: number
  /** Have this ready before the first month, or the early bills arrive too soon. */
  startBalance: number
}

/** `due` holds the bills of the next 12 months, first month first, as positive amounts. */
export function reserveFor(due: readonly number[]): Reserve {
  const monthly = Math.ceil(sum(due) / 12)
  let billed = 0
  let startBalance = 0
  due.forEach((amount, index) => {
    billed += amount
    startBalance = Math.max(startBalance, billed - monthly * (index + 1))
  })
  return { monthly, startBalance }
}
