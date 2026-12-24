import { type CategoryKey, mainOf } from '../categories.js'
import type { Trust } from './catalogue/lines.js'
import { canonical, fold, setOf } from './fold.js'
import { SWISS_PLACES } from './places.js'
import { readText, type Reading, wordsOf } from './reading.js'
import { better, type Candidate, weigh } from './weigh.js'
import { ABROAD, FOREIGN_MONEY, NOT_THE_SHOP, PAID_BACK, PLACES_ABROAD, SAYS_MORE, STREETS } from './words.js'

export interface CatalogueEntry {
  /** Null: a general word, such as RESTAURANT. */
  name: string | null
  category: CategoryKey
  words: readonly string[]
  trust: Trust | 'purchase' | 'surname'
}
export interface Recognised {
  name: string | null
  category: CategoryKey
  trust: Trust
}

interface Pattern {
  entry: CatalogueEntry | null
  words: readonly string[]
  /** What has to follow somewhere after the words. */
  later: readonly string[]
  open: boolean
  /** "RICARDO.CH" */
  isDomain: boolean
  /** "GRAB* A-5X1" */
  hasStar: boolean
  letters: number
  isPlace: boolean
}
export interface Match extends Pattern {
  start: number
  end: number
}

/** Where one also eats, parks or buys something: "Museum Café", "Kantonsspital Parkhaus". The other word says what was paid. */
const PLACES = new Set<CategoryKey>([
  'health.hospital', 'health.laboratory', 'leisure.museums', 'leisure.culture', 'leisure.swimming', 'leisure.sport', 'leisure.skiing', 'leisure.clubs', 'education.university', 'travel.hotel', 'taxes.road', 'taxes.offices',
])

const isNumber = (token: string) => /^\d{3,}$/.test(token)
function patternOf(entry: CatalogueEntry | null, text: string): Pattern {
  const [now, later = ''] = canonical(text).split(' + ') as [string, string?]
  const bare = now.replace(/[*#]/g, '')
  return {
    entry, words: bare.split(/[ .]/), isDomain: bare.includes('.'), hasStar: now.endsWith('#'), later: later ? later.split(' ') : [], open: now.endsWith('*'), letters: bare.length + later.length, isPlace: entry !== null && PLACES.has(entry.category),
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

  function matchesIn({ tokens, gaps, first }: Pick<Reading, 'tokens' | 'gaps' | 'first'>): Match[] {
    const found: Match[] = []
    const take = (patterns: readonly Pattern[] | undefined, start: number) => {
      for (const pattern of patterns ?? []) {
        const at = endOf(pattern, tokens, start)
        // "Bowling Green CH" is no domain. In front it is one, because some banks leave out the dot.
        if (!at || (pattern.isDomain && start > first && gaps[at.end - 1] !== '.') || (pattern.hasStar && !gaps[at.end]?.startsWith('*')) || (pattern.later.length > 0 && !follows(tokens, at.end, pattern.later))) continue
        found.push({ ...pattern, start, end: at.end, letters: pattern.letters - at.missing })
      }
    }
    tokens.forEach((token, start) => {
      take(byWord.get(token), start)
      for (const n of beginnings) {
        if (n > token.length || (n < token.length && STREETS.test(token))) break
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

  /** The word for pay can stand in the note or in the kind of payment: "Musterfirma AG; Zahlungsgrund: Lohn November". */
  function saysPay(raw: string): boolean {
    const tokens = wordsOf(raw)
    return matchesIn({ tokens, gaps: [], first: 0 }).some((m) => m.entry?.category === 'income.salary')
  }

  /**
   * What a text says about the shop. The amount decides about income and refunds; without one, a text that can only be
   * income is taken as money that came in.
   */
  return function look(raw: string, amount?: number): Looked {
    const text = readText(raw)
    if (!text) return NOTHING
    let matches = matchesIn(text)
    if (matches.length === 0 && !text.isBetweenPeople && text.letters >= CUT_FROM) matches = cutOff(text.tokens)

    const blocked = matches.filter((m) => m.entry === null)
    const known = matches.filter((m): m is Candidate => m.entry !== null && !blocked.some((b) => m.start >= b.start && m.end <= b.end))
    const { candidates, shop, isPerson } = known.length > 0 ? weigh(text, known) : { candidates: [], shop: null, isPerson: false }
    const found = decide(candidates, text, shop, amount)
    const { isTransfer, isPaidIn } = text
    if (amount !== undefined && amount > 0 && (!found || mainOf(found.category) !== 'income') && saysPay(raw)) {
      const isEmployer = !isPerson && !text.isTwint && (text.isCompany || found?.trust === 'sure')
      return { found: { name: null, category: 'income.salary', trust: isEmployer ? 'sure' : 'ask' }, shop, isTransfer, isPaidIn }
    }
    return { found, shop, isTransfer, isPaidIn }
  }
}
export interface Looked {
  found: Recognised | null
  /** The name of a shop that is surely meant, whichever way the money went. */
  shop: string | null
  /** Sent from an account, not paid at a till. */
  isTransfer: boolean
  /** Paid in at a counter, not by the shop that is named. */
  isPaidIn: boolean
}
/** No bank cuts shorter texts, so the last word of those is whole. */
const CUT_FROM = 20
const NOTHING: Looked = { found: null, shop: null, isTransfer: false, isPaidIn: false }

const follows = (tokens: readonly string[], from: number, words: readonly string[]) => tokens.some((_, i) => i >= from && words.every((word, n) => tokens[i + n] === word))

/** "Auberge de jeunesse" is no auberge. */
const isInside = (a: Match, b: Match) => a.start >= b.start && a.end <= b.end && a.end - a.start < b.end - b.start
const isIncome = ({ entry }: Candidate) => mainOf(entry.category) === 'income'
/** Of what is equally sure. */
const incomeFirst = (c: Candidate) => (c.trust === 'sure' ? 2 : 0) + (isIncome(c) ? 1 : 0)
/** Offices that also send bills. Everything else in income has no counterpart when money goes out. */
const ALSO_BILLS = new Set<CategoryKey>(['income.pension', 'income.benefits', 'income.child-allowance'])
/** Money that comes in is no refund of these. */
const NEVER_REFUNDED = new Set<CategoryKey>(['loans', 'cash'])

const BACK = setOf(PAID_BACK)
const AWAY = setOf(ABROAD)
/** Both also stand beside a place here: "Porto Ronco", and the machines that give euros. */
const PERHAPS_AWAY = setOf([...PLACES_ABROAD, ...FOREIGN_MONEY])
/** "Au" is a village, and French. */
const HERE = setOf(fold(SWISS_PLACES).split(' ').filter((place) => place.length > 2))
const isAbroad = (tokens: readonly string[]) => tokens.some((t) => AWAY.has(t)) || (tokens.some((t) => PERHAPS_AWAY.has(t)) && !tokens.some((t) => HERE.has(t)))
const MORE = SAYS_MORE.map(([of, words, category]) => ({ of, words: setOf(words.split(' ')), category }))

/** "Swisscom SIM" is mobile, "SBB Halbtax" a pass. A category that already says it, or a table line without one, stays. */
function partOfTheShop({ entry, start, end }: Candidate, tokens: readonly string[], comesIn: boolean): CategoryKey | null {
  const main = mainOf(entry.category)
  const line = MORE.find(({ of, words, category }) => {
    const isMeant = of === entry.category || (of === main && (category === null || mainOf(category) !== main))
    return isMeant && (comesIn || category === null || mainOf(category) !== 'income') && tokens.some((t, i) => (i < start || i >= end) && words.has(t))
  })
  return line?.category ?? null
}

function decide(candidates: Candidate[], { tokens }: Reading, shop: string | null, amount?: number): Recognised | null {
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
  const part = entry.name === null ? null : partOfTheShop(best, tokens, comesIn)
  if (part) return is(part)
  if (entry.category === 'cash.withdrawal' && isAbroad(tokens)) return is('cash.abroad')
  // "BKW Stromrechnung": the shop gives the category, the word says which part of it. Two parts leave it at the main one.
  if (trust === 'sure' && entry.category === main) {
    const parts = new Set(candidates.filter((c) => c.entry.name === null && c.entry.trust === 'sure' && mainOf(c.entry.category) === main).map((c) => c.entry.category))
    parts.delete(main)
    if (parts.size === 1) return is([...parts][0]!)
  }
  return is(entry.category)
}
