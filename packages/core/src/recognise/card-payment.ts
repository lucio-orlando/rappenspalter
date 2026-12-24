import { canonical, setOf } from './fold.js'
import { recognise } from './index.js'
import { namePart } from './noise.js'
import { SWISS_PLACES } from './places.js'
import { isNoise, wordsOf } from './reading.js'
import { BANK_ITSELF, CARD_BANKS, CARD_BILL, CREDIT_CARD, KINDS_OF_CARD, PAYS_A_BILL, STREETS } from './words.js'

/** Which rows are card bills and payments of one. */
const CREDIT = CREDIT_CARD.map(canonical).join('|')
const MIGROS_BANK = ['MIGROS BANK', 'BANQUE MIGROS', 'BANCA MIGROS'].map(canonical).join('|')
/** They only do cards. */
const ISSUER = /\b(?:VISECA|SWISSCARD|CORNER ?CARD|KREDITKARTENRECHNUNG|CREDIT CARD BILL|UBS CARD CENTER|TOP ?CARD SERVICES?|BONUS ?CARD CH)\b/
/** It gives loans too. */
const LENDER = /\bCEMBRA\b/
/** Behind its name these say that it is about a card: a word for one, or a shop that has one with it. */
const CARD_WITH_LENDER = new RegExp(`\\b(?:${CREDIT}|KARTENRECHNUNG|KREDITKARTEN[A-Z]+|VISA|MASTERCARD|[A-Z]*CARDS?|CERTO|CUMULUS|IKEA|FNAC|CONFORAMA|LIPO|TCS|SPAR)\\b`)
/** These do other things too, so the card has to be named. "Topcard" alone is also a pass for skiing. */
const CARD_OF_A_BANK = new RegExp(`\\b(?:(?:(?:MIGROS (?:BANK )?)?CUMULUS|${MIGROS_BANK}|TOP ?CARD|RAIFFEISENBANK|${CARD_BANKS.join('|')})(?: SWITZERLAND)?(?: AG| SA)? (?:${CREDIT}|KREDITKARTENABRECHNUNG)|BONUS ?CARD)\\b`)
/** Two words that only mean the bank together, and the word for the card. */
const BESIDE_THE_NAME = new RegExp(`\\b(?:${MIGROS_BANK}|${CREDIT}|VISA|MASTERCARD)\\b`, 'g')
/** A loan or a fee is spending, whoever takes it. */
const LOAN_OR_FEE = /\b(?:[A-Z]*KREDIT(?!KARTE)[A-Z]*|CREDITO?|LOAN|DARLEHEN[A-Z]*|HYPOTHEK[A-Z]*|(?:AUTO)?LEASING[A-Z]*|RATE|RATEN[A-Z]*|RATEALE|INSTAL?LMENTS?|ACOMPTE|ECHELONNEE?S?|TEILZAHLUNG(?:EN)?|[A-Z]*ZAHLUNGSVERTRAG|PRETS?|MENSUALITES?|PRESTIT[OI]|RATA|[A-Z]*FINANZIERUNG|FINANZKAUF|FINANCEMENT|FINANZIAMENTO|FINANCING|JAHRESBEITRAG|QUOTA ANNUALE|CANONE ANNUO|[A-Z]*GEBUHR(?:EN)?|[A-Z]*SPESEN|ABZAHLUNG|COTISATION|FRAIS|TASSA|SPESE|FEES?|[A-Z]*ZINS(?:EN)?|INTERESTS?|INTERETS?|INTERESS[EI])\b/
/** "Échéance 3/12" is an instalment, "échéance 24.12.2026" the day a bill is due. */
const INSTALMENT = /\bECHEANCE\b(?! (?:LE )?\d{1,2} \d{1,2} 20\d\d\b| LE \d)/
/** Paid at once from the account, and on no bill later. "Direct debit" is how a bill is collected. */
const DEBIT_CARD = /(?<!\b(?:DIRECT|LSV) )\bDEBIT\b(?! DIRECT\b)|\bDEBITKARTEN?\b|\bCARTA DI DEBITO\b/
const NOT_A_LOAN = new RegExp(`\\b(?:${CREDIT}|CREDIT SUISSE)\\b`, 'g')
/** What the bank takes for the payment stands beside the bill. A date is no amount. */
const COSTS = /\b(?:[A-Z]*GEBUHR(?:EN)?|[A-Z]*SPESEN|KOSTEN|FRAIS|SPESE|FEES?) (?:CHF )?([0-4]) (\d\d)\b(?! (?:19|20)\d\d\b)/g
const IN_FRONT = setOf([...PAYS_A_BILL, ...BANK_ITSELF, ...CARD_BANKS, 'ONE', 'C', 'O'])
const BEHIND = setOf([...PAYS_A_BILL, ...BANK_ITSELF, ...CARD_BILL, ...KINDS_OF_CARD, 'POSTFACH', 'MONEY'])
const BEHIND_A_LENDER = setOf(['CASE', 'CASELLA', 'POSTALE', 'LTD', 'KARTE', 'CARTE', 'CARTA', 'KARTENKONTO', 'KUNDENNUMMER'])
const PLACES = setOf(SWISS_PLACES.toUpperCase().normalize('NFD').replace(/\p{M}+/gu, '').split(/[^A-Z]+/))
/** "Hagenholzstrasse 56", "Via Canova 16", but not "Rue du Lac Coiffeur 12" */
const STREET = new RegExp(`\\b(?:[A-Z]*${STREETS.source.replace('$', '')}|(?:${['VIA', 'VIALE', 'PIAZZA', 'RUE', 'AVENUE', 'ROUTE', 'CHEMIN', 'PLACE'].map(canonical).join('|')})(?: [A-Z]+){1,4}) \\d+[A-Z]?\\b`, 'g')
const CARD_PAYMENT_RECEIVED = /\bIHRE ZAHLUNG\b|\bZAHLUNGSEINGANG\b|\bPAYMENT RECEIVED\b|\bIHR ZAHLUNGSEINGANG\b|\bBESTEN DANK\b/

/** Without what says nothing about the kind of payment: an IBAN with spaces, and costs that are less than the row itself. */
const plainWords = (raw: string, amount: number) => wordsOf(raw).join(' ')
  .replace(/\b(?:CH|LI)\d{2}(?: [A-Z\d]{4}){4} [A-Z\d]\b/g, ' ')
  .replace(COSTS, (all, francs: string, rappen: string) => (Number(francs + rappen) < Math.abs(amount) ? ' ' : all))
const split = (text: string) => text.split(' ').filter(Boolean)
const isKnown = (word: string) => BEHIND.has(word) || isNoise(word)
const namesAShop = (text: string) => split(text).some((word) => !isKnown(word) && recognise(word) !== null)
const withoutStreet = (text: string) => text.replace(STREET, (street) => (namesAShop(street) ? street : ' '))

/** Whoever is paid decides: a company that only does cards is paid for the card, whatever else stands there. Of all others the text has to say so. */
function isCardBill(raw: string, amount: number): boolean {
  const all = plainWords(raw, amount).replace(NOT_A_LOAN, ' ')
  if (LOAN_OR_FEE.test(all) || INSTALMENT.test(all)) return false
  const text = plainWords(namePart(raw), amount)
  const isPaid = (found: RegExpExecArray) => split(text.slice(0, found.index).replace(BESIDE_THE_NAME, ' ')).every((word) => IN_FRONT.has(word) || isNoise(word))
  const whole = plainWords(raw, amount)
  const isDebit = (found: RegExpExecArray) => DEBIT_CARD.test(whole.slice(whole.indexOf(found[0]) + found[0].length))
  const issuer = ISSUER.exec(text)
  if (issuer && isPaid(issuer)) return !isDebit(issuer) && !(issuer[0].startsWith('BONUS') && namesAShop(text.slice(issuer.index)))
  // Cards have a number, loans have a contract.
  if (/\bVERTRAG\b/.test(all)) return false
  const card = LENDER.exec(text) ?? CARD_OF_A_BANK.exec(text)
  if (!card || !isPaid(card) || isDebit(card)) return false
  const behind = text.slice(card.index + card[0].length)
  if (card[0] === 'CEMBRA') return CARD_WITH_LENDER.test(behind) || split(withoutStreet(behind)).every((word) => isKnown(word) || BEHIND_A_LENDER.has(word) || PLACES.has(word))
  // A bonus card without the name of the company can be from a shop there.
  if (/^BONUS ?CARD$/.test(card[0])) return split(behind).every(isKnown)
  // "8098 Zürich" is where the bank is. Everything else behind the card can be a shop.
  const address = /\b\d{4}((?: [A-Z]+)+)$/.exec(behind)
  const isPlace = address !== null && split(address[1]!).every((word) => PLACES.has(word))
  return split(withoutStreet(isPlace ? behind.slice(0, address.index) : behind)).every(isKnown)
}

/** Whether a row pays the bill of a credit card, or is that payment as it arrives on the card. Neither is spending or income of its own. */
export function cardPayment(row: { text: string; amount: number; onCard: boolean }): 'bill' | 'received' | null {
  if (row.onCard) return row.amount > 0 && CARD_PAYMENT_RECEIVED.test(row.text.toUpperCase()) ? 'received' : null
  return row.amount < 0 && isCardBill(row.text, row.amount) ? 'bill' : null
}
