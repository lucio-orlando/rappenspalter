import { type CategoryKey, mainOf } from '../categories.js'
import { BILLS } from './catalogue/bills.js'
import { FOOD } from './catalogue/food.js'
import type { Line, Lines } from './catalogue/lines.js'
import { MOBILITY } from './catalogue/mobility.js'
import { SHOPPING } from './catalogue/shopping.js'
import { type CatalogueEntry, createMatcher, type Recognised } from './matcher.js'

export type { Trust } from './catalogue/lines.js'
export { canonical, fold } from './fold.js'
export type { CatalogueEntry, Recognised } from './matcher.js'

const entriesOf = (lines: Lines) =>
  (Object.entries(lines) as [CategoryKey, readonly Line[]][]).flatMap(([category, shops]) =>
    shops.map(([name, words, trust = 'sure']): CatalogueEntry => ({ name, category, words: words.split(' | '), trust })),
  )
export const CATALOGUE: readonly CatalogueEntry[] = [FOOD, SHOPPING, MOBILITY, BILLS].flatMap(entriesOf)

const look = createMatcher(CATALOGUE)

/** The category of a booking, as far as its text and the direction of the money say so. */
export const recognise = (text: string, amount?: number): Recognised | null => look(text, amount).found
/** The same, with the name of the shop. That one does not depend on the direction of the money. */
export const lookAt = look

/** Banks, pension funds, cash, loans and pay: the other side can well be an account that is imported here. */
const CAN_BE_OWN = new Set<CategoryKey>(['invested', 'income', 'cash', 'fees', 'loans'])
const CAN_BE_OWN_PARTS = new Set<CategoryKey>(['housing.mortgage', 'other-insurance.life'])
/** At a till these words are enough. On a transfer they can be a note. */
const CLEAR_WORDS = new Set<CategoryKey>(['restaurants.restaurant', 'restaurants.takeaway', 'health.pharmacy'])

/**
 * Whether this can only be a payment to or from a shop, and never the other side of an own transfer. It has to be a
 * shop we know by name. Words such as Miete, Ferien or Steuern do not count: people write them on their own transfers,
 * and a transfer taken for a purchase would count the same money twice.
 */
export function isShopPayment(text: string, amount: number): boolean {
  const { found, isTransfer, isPaidIn } = look(text, amount)
  if (amount > 0 && isPaidIn) return false
  if (found?.trust !== 'sure') return false
  if (found.name === null) return !isTransfer && CLEAR_WORDS.has(found.category)
  return !CAN_BE_OWN.has(mainOf(found.category)) && !CAN_BE_OWN_PARTS.has(found.category)
}
