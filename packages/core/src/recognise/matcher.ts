import { type CategoryKey, mainOf } from '../categories.js'
import type { Trust } from './catalogue/lines.js'
import { LONGEST, namePart } from './noise.js'
import {
  ARTICLES, COMPANY_WORDS, FIRST_NAMES, LEAD_WORDS, NOT_THE_SHOP, OWN_ACCOUNT, PAID_BACK, PURPOSE_LABELS, SENT_WORDS, TITLES, TO_AND_FROM, TRANSFER_WORDS,
} from './words.js'

export interface CatalogueEntry {
  /** Null: a general word, such as RESTAURANT. */
  name: string | null
  category: CategoryKey
  words: readonly string[]
  trust: Trust | 'purchase'
}
export interface Recognised {
  name: string | null
  category: CategoryKey
  trust: Trust
}

const unaccent = (text: string) => {
  const upper = text.toUpperCase()
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(upper)) return upper
  return upper.normalize('NFD').replace(/\p{M}+/gu, '').replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/Ø/g, 'O').replace(/Ł/g, 'L')
}
/** "Disney+" is Disney Plus, but "Bau+Hobby" are two words. */
const spellOut = (text: string) => text.replace(/([A-Z0-9])\+(?![A-Z0-9])/g, '$1 PLUS ')
/** Capitals, no accents, spaces for signs: how words are written in the catalogue. */
export const fold = (text: string): string => spellOut(unaccent(text)).replace(/[^A-Z0-9]+/g, ' ').trim()
/** Ü, UE and U are the same letter here: ZÜRICH, ZUERICH and ZURICH. */
export const canonical = (folded: string): string => folded.replace(/([AOU])E/g, '$1')

interface Pattern {
  entry: CatalogueEntry | null
  words: readonly string[]
  /** What has to follow somewhere after the words. */
  later: readonly string[]
  open: boolean
  letters: number
  isPlace: boolean
}
interface Match extends Pattern {
  start: number
  end: number
}
/** A match that counts, with what it is worth in this text. */
interface Candidate extends Match {
  entry: CatalogueEntry
  trust: Trust
}

/** Where one also eats, parks or buys something: "Museum Café", "Kantonsspital Parkhaus". The other word says what was paid. */
const PLACES = new Set<CategoryKey>([
  'health.hospital', 'leisure.museums', 'leisure.culture', 'leisure.swimming', 'leisure.sport', 'leisure.skiing', 'leisure.clubs', 'education.university', 'travel.hotel', 'taxes.road', 'taxes.offices',
])

const isNumber = (token: string) => /^\d{3,}$/.test(token)
/** Card and reference numbers, masked or not. */
const isNoise = (token: string) => /^(\d+|X{2,}\d*|[A-Z]*\d[A-Z\d]*\d[A-Z\d]*\d[A-Z\d]*)$/.test(token)
const setOf = (list: readonly string[]) => new Set(list.map(canonical))
const [LEAD, TO, TRANSFER, SENT, ARTICLE, COMPANY, TITLE, BACK, NAMES] = [
  LEAD_WORDS, TO_AND_FROM, TRANSFER_WORDS, SENT_WORDS, ARTICLES, COMPANY_WORDS, TITLES, PAID_BACK, FIRST_NAMES,
].map(setOf) as [Set<string>, Set<string>, Set<string>, Set<string>, Set<string>, Set<string>, Set<string>, Set<string>, Set<string>]
const OWN = OWN_ACCOUNT.map((phrase) => ` ${canonical(phrase)} `)
const PURPOSE = new RegExp(`\\b(?:${PURPOSE_LABELS.join('|')}) ?:`, 'i')
const MOBILE = /(\+41|\b0041) ?\(?0?\)?7[\d ]|\b07[5-9] ?[\dX*]{3} ?[\dX*]{2}|\+\d{10,}/

function patternOf(entry: CatalogueEntry | null, text: string): Pattern {
  const [now, later = ''] = canonical(text).split(' + ') as [string, string?]
  const bare = now.replaceAll('*', '')
  return {
    entry, words: bare.split(' '), later: later ? later.split(' ') : [], open: now.endsWith('*'), letters: bare.length + later.length, isPlace: entry !== null && PLACES.has(entry.category),
  }
}

/** Everything is looked up by the first word, so the length of the catalogue does not matter. */
export function createMatcher(catalogue: readonly CatalogueEntry[]) {
  const byWord = new Map<string, Pattern[]>()
  const byBeginning = new Map<string, Pattern[]>()
  const byEnd = new Map<string, Pattern[]>()
  const put = (map: Map<string, Pattern[]>, pattern: Pattern) => {
    const known = map.get(pattern.words[0]!)
    if (known) known.push(pattern)
    else map.set(pattern.words[0]!, [pattern])
  }
  for (const text of NOT_THE_SHOP) put(byWord, patternOf(null, text))
  for (const entry of catalogue) {
    for (const text of entry.words) {
      const pattern = patternOf(entry, text)
      put(text.startsWith('*') ? byEnd : pattern.open && pattern.words.length === 1 ? byBeginning : byWord, pattern)
    }
  }
  const lengths = (map: Map<string, unknown>) => [...new Set([...map.keys()].map((k) => k.length))].sort((a, b) => a - b)
  const beginnings = lengths(byBeginning)
  const ends = lengths(byEnd)
  const longWords = [...byWord.values()].flat().filter((p) => p.entry && p.words.length === 1 && p.words[0]!.length >= 8 && p.later.length === 0).sort((a, b) => (a.words[0]! < b.words[0]! ? -1 : 1))

  /** Where the pattern ends, or nothing. Branch numbers may stand between its words, and the bank may have cut off the last one. */
  function endOf({ words, open, letters }: Pattern, tokens: readonly string[], start: number): { end: number; missing: number } | null {
    let at = start
    for (let i = 1; i < words.length; i++) {
      at++
      while (at < tokens.length - 1 && isNumber(tokens[at]!) && tokens[at] !== words[i]) at++
      const [token, word] = [tokens[at], words[i]!]
      if (token === undefined) return null
      if (token === word) continue
      if (i < words.length - 1) return null
      if (open && token.startsWith(word)) continue
      const isCutOff = at === tokens.length - 1 && letters >= 8 && word.length >= 6 && token.length >= 4 && word.startsWith(token)
      return isCutOff ? { end: at + 1, missing: word.length - token.length } : null
    }
    return { end: at + 1, missing: 0 }
  }

  function matchesIn(tokens: readonly string[]): Match[] {
    const found: Match[] = []
    const take = (patterns: readonly Pattern[] | undefined, start: number) => {
      for (const pattern of patterns ?? []) {
        const at = endOf(pattern, tokens, start)
        if (!at || (pattern.later.length > 0 && !follows(tokens, at.end, pattern.later))) continue
        found.push({ ...pattern, start, end: at.end, letters: pattern.letters - at.missing })
      }
    }
    tokens.forEach((token, start) => {
      take(byWord.get(token), start)
      for (const n of beginnings) {
        if (n > token.length) break
        take(byBeginning.get(token.slice(0, n)), start)
      }
      for (const n of ends) {
        if (n > token.length) break
        take(byEnd.get(token.slice(-n)), start)
      }
    })
    return found
  }

  /** The last word may be cut off. It counts when most of it is there and it can only be one thing. */
  function cutOff(tokens: readonly string[]): Match[] {
    const token = tokens.at(-1)
    if (!token || token.length < 7 || /\d/.test(token)) return []
    let [low, high] = [0, longWords.length]
    while (low < high) {
      const middle = (low + high) >> 1
      if (longWords[middle]!.words[0]! < token) low = middle + 1
      else high = middle
    }
    const options: Pattern[] = []
    while (longWords[low]?.words[0]!.startsWith(token)) options.push(longWords[low++]!)
    const [first] = options
    if (!first || options.some((o) => o.entry!.category !== first.entry!.category) || token.length < first.words[0]!.length * 0.7) return []
    return [{ ...first, start: tokens.length - 1, end: tokens.length }]
  }

  /**
   * What a text says about the shop. The amount decides about income and refunds; without one, a text that can only be
   * income is taken as money that came in.
   */
  return function look(raw: string, amount?: number): Looked {
    const part = namePart(raw).slice(0, LONGEST).split(PURPOSE, 1)[0]!
    const { tokens, commas, hyphens, initials } = split(part)
    if (tokens.length === 0) return NOTHING
    let matches = matchesIn(tokens)
    if (matches.length === 0 && part.trim().length >= CUT_FROM) matches = cutOff(tokens)
    if (matches.length === 0) return NOTHING

    const blocked = matches.filter((m) => m.entry === null)
    const { candidates, isTransfer } = weigh(
      matches.filter((m): m is Candidate => m.entry !== null && !blocked.some((b) => m.start >= b.start && m.end <= b.end)),
      { raw, tokens, commas, hyphens, initials },
    )
    const shop = candidates.filter((c) => c.entry.name !== null && c.trust === 'sure').sort(better)[0]?.entry.name ?? null
    return { found: decide(candidates, tokens, shop, amount), shop, isTransfer }
  }
}
export interface Looked {
  found: Recognised | null
  /** The name of a shop that is surely meant, whichever way the money went. */
  shop: string | null
  /** Sent from an account, not paid at a till. */
  isTransfer: boolean
}
/** No bank cuts shorter texts, so the last word of those is whole. */
const CUT_FROM = 20
const NOTHING: Looked = { found: null, shop: null, isTransfer: false }

const follows = (tokens: readonly string[], from: number, words: readonly string[]) => tokens.some((_, i) => i >= from && words.every((word, n) => tokens[i + n] === word))

interface Split {
  tokens: string[]
  /** Whether a comma, or nothing but a hyphen, stands before the word with this number. */
  commas: boolean[]
  hyphens: boolean[]
  /** "M. Keller" */
  initials: boolean[]
}
function split(part: string): Split {
  const text = spellOut(unaccent(part))
  const result: Split = { tokens: [], commas: [], hyphens: [], initials: [] }
  let last = 0
  for (const { 0: word, index } of text.matchAll(/[A-Z0-9]+/g)) {
    const gap = text.slice(last, index)
    last = index + word.length
    result.tokens.push(canonical(word))
    result.commas.push(gap.includes(','))
    result.hyphens.push(gap === '-')
    result.initials.push(word.length === 1 && text[last] === '.' && /^\. ?[A-Z]{2}/.test(text.slice(last, last + 4)))
  }
  return result
}

/** What every match is worth here: a name is worth nothing next to a person, and less when money is sent than at a till. */
function weigh(matches: Candidate[], { raw, tokens, commas, hyphens, initials }: Split & { raw: string }): { candidates: Candidate[]; isTransfer: boolean } {
  let first = 0
  let isTo = false
  while (first < tokens.length - 1 && (LEAD.has(tokens[first]!) || isNoise(tokens[first]!) || (first > 0 && TO.has(tokens[first]!)))) {
    if (TO.has(tokens[first]!)) isTo = true
    first++
  }
  const lead = tokens.slice(0, first)
  const rest = !raw.includes(';') ? [] : canonical(fold(raw.slice(0, LONGEST))).split(' ')
  const isTransfer = isTo || lead.some((t) => TRANSFER.has(t)) || (lead[0] === GUTSCHRIFT && first === 1) || rest.some((t) => TRANSFER.has(t))
  const isMoved = lead.some((t) => MOVED.has(t))
  const isBetweenPeople = isTransfer || lead.includes('TWINT') || rest.includes('TWINT')
  const line = ` ${tokens.join(' ')} `
  const isOwn = tokens.some((t) => t.endsWith('KONTO')) || OWN.some((phrase) => line.includes(phrase))
  const isCompany = tokens.some((t, i) => i >= first && COMPANY.has(t))

  const isCovered = (i: number) => matches.some((m) => m.end - m.start > 1 && m.start <= i && i < m.end)
  const isPersonal = (i: number) => NAMES.has(tokens[i]!) && !isCovered(i)
  const isShopWord = (i: number) => matches.some((m) => m.start === i && m.entry.name !== null)
  let person = Infinity
  if (isBetweenPeople && (lead.some((t) => SENT.has(t)) || MOBILE.test(raw))) person = first
  for (let i = first; i < tokens.length && i < person; i++) {
    const isName = isPersonal(i)
    if (isName && commas[i] && i - first <= 3) person = first
    else if (isName && i === first && isShopWord(i + 1)) person = i
    else if (isBetweenPeople && ((isName && !isCompany) || TITLE.has(tokens[i]!) || (initials[i] && !isCovered(i)))) person = i
  }

  const candidates = matches.flatMap((match): Candidate[] => {
    const { entry, start, end } = match
    const main = mainOf(entry.category)
    if (isOwn && !OWN_MONEY.has(main) && entry.category !== 'income.interest') return []
    const isFirst = start <= first || (start === first + 1 && ARTICLE.has(tokens[first]!))
    const isPurchaseOnly = entry.trust === 'purchase'
    let trust: Trust = entry.trust === 'ask' ? 'ask' : 'sure'
    if (entry.name !== null) {
      const isOneWord = end - start === 1
      if (start >= person || (isOneWord && start > first && isPersonal(start - 1))) return []
      if (isOneWord && isTransfer && !isFirst) return []
      if (isOneWord && isBetweenPeople && [start, end].some((i) => hyphens[i] && /^[A-Z]{3,}$/.test(tokens[i === start ? i - 1 : i]!))) return []
      if (person < Infinity && isOneWord) trust = 'ask'
      if (isPurchaseOnly && (isTransfer || !isFirst)) trust = 'ask'
    } else if (start >= person || (isPurchaseOnly && (isTransfer || person < Infinity)) || (isTo && !isFirst && !isCompany)) trust = 'ask'
    if (isMoved && !OWN_MONEY.has(main)) trust = 'ask'
    return [{ ...match, trust }]
  })
  return { candidates, isTransfer }
}
const GUTSCHRIFT = 'GUTSCHRIFT'
const MOVED = setOf(['UEBERTRAG', 'KONTOUEBERTRAG'])
/** What can still be meant when the text names an own account. */
const OWN_MONEY = new Set(['invested', 'fees', 'cash'])

const rank = ({ entry, trust, isPlace }: Candidate) => (trust === 'ask' ? 0 : isPlace ? 2 : 4) + (entry.name === null ? 0 : 1)
const better = (a: Candidate, b: Candidate) =>
  rank(b) - rank(a) || b.words.length + b.later.length - a.words.length - a.later.length || b.letters - a.letters || a.start - b.start

/** "Auberge de jeunesse" is no auberge. */
const isInside = (a: Match, b: Match) => a.start >= b.start && a.end <= b.end && a.end - a.start < b.end - b.start
const isIncome = ({ entry }: Candidate) => mainOf(entry.category) === 'income'
/** Of what is equally sure. */
const incomeFirst = (c: Candidate) => (c.trust === 'sure' ? 2 : 0) + (isIncome(c) ? 1 : 0)
/** Offices that also send bills. Everything else in income has no counterpart when money goes out. */
const ALSO_BILLS = new Set<CategoryKey>(['income.pension', 'income.benefits', 'income.child-allowance'])
/** Money that comes in is no refund of these. */
const NEVER_REFUNDED = new Set(['loans', 'cash'])

function decide(candidates: Candidate[], tokens: readonly string[], shop: string | null, amount?: number): Recognised | null {
  const comesIn = amount === undefined ? candidates.some((c) => isIncome(c) && c.trust === 'sure') : amount > 0
  const usable = comesIn ? candidates : candidates.flatMap((c) => (!isIncome(c) ? [c] : ALSO_BILLS.has(c.entry.category) ? [{ ...c, trust: 'ask' as const }] : []))
  const [best] = usable.filter((c) => !usable.some((o) => isInside(c, o))).sort((a, b) => (comesIn ? incomeFirst(b) - incomeFirst(a) : 0) || better(a, b))
  if (!best) return null
  const { entry, trust } = best
  const main = mainOf(entry.category)
  const is = (category: CategoryKey, as = trust): Recognised => ({ name: as === 'sure' ? (shop ?? entry.name) : entry.name, category, trust: as })

  if (comesIn) {
    const isPaidBack = tokens.some((t) => BACK.has(t))
    if (isPaidBack && trust === 'sure' && main === 'taxes') return is('income.tax-refund')
    if (isPaidBack && trust === 'sure' && (main === 'health-insurance' || main === 'other-insurance')) return is('income.insurance-refund')
    if (entry.category === 'housing.rent') return is('income.rent', 'ask')
    if (NEVER_REFUNDED.has(main)) return is(entry.category, 'ask')
  }
  // "BKW Stromrechnung": the shop gives the category, the word says which part of it. Two parts leave it at the main one.
  if (trust === 'sure' && entry.category === main) {
    const parts = new Set(candidates.filter((c) => c.entry.name === null && c.entry.trust === 'sure' && mainOf(c.entry.category) === main).map((c) => c.entry.category))
    parts.delete(main)
    if (parts.size === 1) return is([...parts][0]!)
  }
  return is(entry.category)
}
