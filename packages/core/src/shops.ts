import type { CategoryKey } from './categories.js'
import { canonical, setOf } from './recognise/fold.js'
import { namePart } from './recognise/noise.js'
import { SWISS_PLACES } from './recognise/places.js'
import { isNoise, wordsOf } from './recognise/reading.js'
import { BANK_ITSELF, CARD_BANKS, CARD_BILL, CREDIT_CARD, KINDS_OF_CARD, PAYS_A_BILL } from './recognise/words.js'

/** Which rows are card bills and payments of one. The shops themselves are in recognise/catalogue. */
const CREDIT = CREDIT_CARD.map(canonical).join('|')
const MIGROS_BANK = 'MIGROS BANK|BANQUE MIGROS|BANCA MIGROS'
/** They only do cards. Cembra also gives loans, see below. */
const ISSUER = /\b(?:VISECA|SWISSCARD|CEMBRA|CORNER ?CARD|KREDITKARTENRECHNUNG|CREDIT CARD BILL|UBS CARD CENTER|TOP ?CARD SERVICE|BONUS ?CARD CH)\b/
/** These do other things too, so the card has to be named. "Topcard" alone is also a pass for skiing. */
const CARD_OF_A_BANK = new RegExp(`\\b(?:(?:(?:MIGROS (?:BANK )?)?CUMULUS|${MIGROS_BANK}|TOP ?CARD|RAIFFEISENBANK|${CARD_BANKS.join('|')})(?: SWITZERLAND)?(?: AG| SA)? (?:${CREDIT}|KREDITKARTENABRECHNUNG)|BONUS ?CARD)\\b`)
/** Two words that only mean the bank together, and the word for the card. */
const BESIDE_THE_NAME = new RegExp(`\\b(?:${MIGROS_BANK}|${CREDIT}|VISA|MASTERCARD)\\b`, 'g')
const NAMED_CARD = new RegExp(`\\b(?:${CREDIT}|VISA|MASTERCARD)\\b`)
/** A loan or a fee is spending, whoever takes it. */
const LOAN_OR_FEE = /\b(?:[A-Z]*KREDIT(?!KARTE)[A-Z]*|CREDITO?|LOAN|DARLEHEN[A-Z]*|HYPOTHEK[A-Z]*|(?:AUTO)?LEASING[A-Z]*|RATEN?|RATENZAHLUNG(?:EN)?|TEILZAHLUNG(?:EN)?|PRETS?|MENSUALITES?|PRESTIT[OI]|RATA|JAHRESBEITRAG|[A-Z]*GEBUHR(?:EN)?|COTISATION|FRAIS|TASSA|SPESE|FEE|[A-Z]*ZINS(?:EN)?)\b/
const NOT_A_LOAN = new RegExp(`\\b(?:${CREDIT}|CREDIT SUISSE)\\b`, 'g')
const IN_FRONT = setOf([...PAYS_A_BILL, ...BANK_ITSELF, ...CARD_BANKS])
const BEHIND = setOf([...PAYS_A_BILL, ...BANK_ITSELF, ...CARD_BILL, ...KINDS_OF_CARD])
const PLACES = setOf(SWISS_PLACES.toUpperCase().normalize('NFD').replace(/\p{M}+/gu, '').split(/[^A-Z]+/))
const CARD_PAYMENT_RECEIVED = /\bIHRE ZAHLUNG\b|\bZAHLUNGSEINGANG\b|\bPAYMENT RECEIVED\b|\bIHR ZAHLUNGSEINGANG\b|\bBESTEN DANK\b/

/** In doubt it is none: then Review asks, while a purchase taken for a bill would silently be missing. */
function isCardBill(raw: string, category: CategoryKey | null): boolean {
  if (category !== null || LOAN_OR_FEE.test(wordsOf(raw).join(' ').replace(NOT_A_LOAN, ' '))) return false
  const text = wordsOf(namePart(raw)).join(' ')
  const issuer = ISSUER.exec(text)
  const card = issuer ?? CARD_OF_A_BANK.exec(text)
  if (!card) return false
  const front = text.slice(0, card.index).replace(BESIDE_THE_NAME, ' ')
  if (!split(front).every((word) => IN_FRONT.has(word) || isNoise(word))) return false
  const rest = text.slice(card.index + card[0].length)
  // An issuer is followed by its address. Behind the word for the card itself there can be a shop.
  const named = issuer && NAMED_CARD.exec(rest)
  if (issuer && !named) return true
  const behind = named ? rest.slice(named.index + named[0].length) : rest
  // "8098 Zürich" is where the bank is. A bonus card without the name of the company can be from a shop there.
  const address = /^BONUS ?CARD$/.test(card[0]) ? null : /\b\d{4}((?: [A-Z]+)+)$/.exec(behind)
  const isPlace = address !== null && split(address[1]!).every((word) => PLACES.has(word))
  return split(isPlace ? behind.slice(0, address.index) : behind).every((word) => BEHIND.has(word) || isNoise(word))
}
const split = (text: string) => text.split(' ').filter(Boolean)

/** Whether a row pays the bill of a credit card, or is that payment as it arrives on the card. Neither is spending or income of its own. */
export function cardPayment(row: { text: string; amount: number; onCard: boolean; category: CategoryKey | null }): 'bill' | 'received' | null {
  if (row.onCard) return row.amount > 0 && CARD_PAYMENT_RECEIVED.test(row.text.toUpperCase()) ? 'received' : null
  return row.amount < 0 && isCardBill(row.text, row.category) ? 'bill' : null
}
