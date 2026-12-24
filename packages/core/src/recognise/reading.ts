import { canonical, fold, setOf, spellOut, unaccent } from './fold.js'
import { LONGEST, namePart } from './noise.js'
import { AT_A_TILL, CARD_BANKS, CARD_BILL, COMPANY_WORDS, CREDIT_CARD, INCOMING_WORDS, INNER_WORDS, KINDS_OF_PAYMENT, LEAD_WORDS, MOVED_WORDS, OWN_ACCOUNT, PAID_IN, PHONE_PAY, PURPOSE_LABELS, SENT_WORDS, TO_AND_FROM, TO_IN_FRONT, TRANSFER_WORDS } from './words.js'

/** A text, cut into words, and what it says about the kind of payment. Nothing here knows the catalogue. */
export interface Reading {
  /** How long the part with the name is. */
  letters: number
  tokens: string[]
  /** Which sign stands before the word with this number. */
  gaps: string[]
  /** "M. Keller" */
  initials: boolean[]
  /** The first word of whoever is paid. In front of it stands how it was paid. */
  first: number
  /** "an", "von", "to": somebody is named. */
  isTo: boolean
  /** Sent from an account, not paid at a till. */
  isTransfer: boolean
  /** Moved from one own account to another. */
  isMoved: boolean
  isTwint: boolean
  /** A payment that can go to a person as well as to a shop. */
  isBetweenPeople: boolean
  /** Only people send each other money like this. */
  isSent: boolean
  /** Names an own account. */
  isOwn: boolean
  /** Money that only changes its place: on to a savings account, or for the bill of a credit card. */
  isOwnMove: boolean
  isCompany: boolean
  /** Paid in at a counter: whoever is named took the money for somebody else. */
  isPaidIn: boolean
}

const LEAD = setOf(LEAD_WORDS)
const INNER = setOf(INNER_WORDS)
const TO = setOf(TO_AND_FROM)
const TO_FIRST = setOf(TO_IN_FRONT)
const TRANSFER = setOf(TRANSFER_WORDS)
const SENT = setOf(SENT_WORDS)
const COMPANY = setOf(COMPANY_WORDS)
const MOVED = setOf(MOVED_WORDS)
const TILL = setOf(AT_A_TILL)
const IN = setOf(PAID_IN)
const INCOMING = setOf(INCOMING_WORDS)
const KINDS = setOf(KINDS_OF_PAYMENT)
const phrases = (list: readonly string[]) => list.map((phrase) => ` ${canonical(phrase)} `)
const OWN = phrases(OWN_ACCOUNT)
const CREDIT = phrases(CREDIT_CARD)
const BILL = setOf(CARD_BILL)
const BANKS = setOf(CARD_BANKS)
const PHONES = setOf(PHONE_PAY)
const PURPOSE = new RegExp(`\\b(?:${PURPOSE_LABELS.join('|')}) ?:`, 'i')
const MOBILE = /(\+41|\b0041) ?\(?0?\)?7[\d ]|\b07[5-9] ?[\dX*]{3} ?[\dX*]{2}|\+\d{10,}/
/** Card and reference numbers, masked or not. */
export const isNoise = (token: string) => /^(\d+|X{2,}\d*|[A-Z]*\d[A-Z\d]*\d[A-Z\d]*\d[A-Z\d]*)$/.test(token)

/** All words, whoever wrote them. */
export const wordsOf = (raw: string): string[] => canonical(fold(raw.slice(0, LONGEST))).split(' ')

export function readText(raw: string): Reading | null {
  // What a person wrote about the payment says nothing about the shop.
  const part = namePart(raw).slice(0, LONGEST).split(PURPOSE, 1)[0]!
  const { tokens, gaps, initials } = split(part)
  if (tokens.length === 0) return null

  let first = 0
  let isTo = false
  const isLead = (token: string, next: string) => LEAD.has(token) || isNoise(token) || (PHONES.has(token) && next === 'PAY') || (token === 'PAY' && first > 0)
    || (BANKS.has(token) && (first > 0 || TILL.has(next))) || (first > 0 ? TO.has(token) || INNER.has(token) : TO_FIRST.has(token))
  for (; first < tokens.length - 1 && isLead(tokens[first]!, tokens[first + 1]!); first++) isTo ||= TO.has(tokens[first]!)
  const lead = tokens.slice(0, first)
  // Banks that write "name; address; kind of payment" say it behind the name.
  const behind = raw.includes(';') ? wordsOf(raw) : []
  const says = (words: ReadonlySet<string>) => lead.some((t) => words.has(t)) || behind.some((t) => words.has(t))

  const isTwint = lead.includes('TWINT') || behind.includes('TWINT')
  const isTransfer = isTo || says(TRANSFER) || (first === 1 && INCOMING.has(lead[0]!))
  const isAtATill = lead.some((t) => TILL.has(t))
  const kind = raw.includes(';') ? wordsOf(raw.slice(raw.indexOf(';')).split(PURPOSE, 1)[0]!) : []
  const isKindForPeople = kind.some((t) => KINDS.has(t)) && !kind.some((t) => TILL.has(t))
  const line = ` ${tokens.join(' ')} `
  const isOwn = tokens.some((t) => t.endsWith('KONTO')) || OWN.some((phrase) => line.includes(phrase))
  const isPaidIn = tokens.some((t) => IN.has(t))
  const isCardBill = CREDIT.some((phrase) => line.includes(phrase)) && tokens.some((t) => BILL.has(t))
  return {
    letters: part.trim().length, tokens, gaps, initials, first, isTo, isTransfer, isTwint,
    isMoved: lead.some((t) => MOVED.has(t)),
    isBetweenPeople: isTransfer || (first > 0 && !isAtATill && !lead.every((t) => isNoise(t) || PROVIDERS.has(t))) || ((isTwint || isKindForPeople) && !isAtATill),
    isSent: says(SENT) || SENT.has(tokens.at(-1)!) || ((isTransfer || isTwint) && MOBILE.test(raw)),
    isOwn: isOwn || isCardBill,
    isOwnMove: isCardBill || (isOwn && (isPaidIn || tokens.some((t) => MOVED.has(t)))),
    isCompany: tokens.some((t, i) => i >= first && COMPANY.has(t)),
    isPaidIn,
  }
}
/** They stand in front of a shop that takes cards. */
const PROVIDERS = setOf(['SUMUP', 'SQ', 'PAYPAL', 'ZETTLE', 'IZETTLE', 'WL', 'PP', 'SP', 'WWW'])

function split(part: string): Pick<Reading, 'tokens' | 'gaps' | 'initials'> {
  const text = spellOut(unaccent(part))
  const result: Pick<Reading, 'tokens' | 'gaps' | 'initials'> = { tokens: [], gaps: [], initials: [] }
  let last = 0
  for (const { 0: word, index } of text.matchAll(/[A-Z0-9]+/g)) {
    result.gaps.push(text.slice(last, index))
    last = index + word.length
    result.tokens.push(canonical(word))
    result.initials.push(word.length === 1 && text[last] === '.' && /^\. ?[A-Z]{2}/.test(text.slice(last, last + 4)))
  }
  return result
}
