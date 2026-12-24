import { type CategoryKey, mainOf } from './categories.js'
import { fold } from './recognise/fold.js'
import { namePart } from './recognise/noise.js'
import { CARD_BANKS, CREDIT_CARD } from './recognise/words.js'

/** Which rows are card bills and payments of one. The shops themselves are in recognise/catalogue. */
const CARD_ISSUERS = /\b(?:VISECA|SWISSCARD|CEMBRA|CORNER ?CARD|KREDITKARTENRECHNUNG|CREDIT CARD BILL|UBS CARD CENTER|TOP ?CARD SERVICE)\b/
/**
 * These sell other things too, so the card has to be named, with nothing behind it but the bill or the address:
 * "Einkauf UBS Kreditkarte, Sonnenhof Seon" is a purchase.
 */
const CARD_OF_A_BANK = new RegExp(
  `\\b(?:(?:MIGROS BANK|BANQUE MIGROS|BANCA MIGROS|CUMULUS|${CARD_BANKS.join('|')})(?: SWITZERLAND)?(?: AG| SA)? (?:${CREDIT_CARD.join('|')}|KREDITKARTENABRECHNUNG)|BONUS ?CARD|TOP ?CARD)(?: (?:CH|AG|RECHNUNG|ABRECHNUNG|SALDO|CUMULUS|(?!20)\\d{4} [A-Z ]+$|\\d+))*$`,
)
const CARD_PAYMENT_RECEIVED = /\bIHRE ZAHLUNG\b|\bZAHLUNGSEINGANG\b|\bPAYMENT RECEIVED\b|\bIHR ZAHLUNGSEINGANG\b|\bBESTEN DANK\b/

/** The category is what the catalogue is sure of: some of them also give loans and take fees. */
const isCardBill = (raw: string, category: CategoryKey | null): boolean =>
  category === null ? CARD_ISSUERS.test(fold(raw)) || CARD_OF_A_BANK.test(fold(namePart(raw))) : mainOf(category) !== 'loans' && CARD_ISSUERS.test(fold(raw))

/** Whether a row pays the bill of a credit card, or is that payment as it arrives on the card. Neither is spending or income of its own. */
export function cardPayment(row: { text: string; amount: number; onCard: boolean; category: CategoryKey | null }): 'bill' | 'received' | null {
  if (row.onCard) return row.amount > 0 && CARD_PAYMENT_RECEIVED.test(row.text.toUpperCase()) ? 'received' : null
  return row.amount < 0 && isCardBill(row.text, row.category) ? 'bill' : null
}
