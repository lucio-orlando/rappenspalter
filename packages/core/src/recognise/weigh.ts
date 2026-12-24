import { type CategoryKey, mainOf } from '../categories.js'
import type { Trust } from './catalogue/lines.js'
import { fold, setOf } from './fold.js'
import type { CatalogueEntry, Match } from './matcher.js'
import { SWISS_PLACES } from './places.js'
import type { Reading } from './reading.js'
import { ARTICLES, BANK_WORDS, BILL_WORDS, COMPANY_WORDS, FIRST_NAMES, PLACES_ABROAD, SHOP_ENDINGS, SHOP_WORDS, SMALL_WORDS, STREETS, TITLES } from './words.js'

/** A match that counts, with what it is worth in this text. */
export interface Candidate extends Match {
  entry: CatalogueEntry
  trust: Trust
}
export interface Weighed {
  candidates: Candidate[]
  /** The name of a shop that is surely meant, whichever way the money went. */
  shop: string | null
  isPerson: boolean
}

const NAMES = setOf(FIRST_NAMES)
const TITLE = setOf(TITLES)
const ARTICLE = setOf(ARTICLES)
const SMALL = setOf([...ARTICLES, ...SMALL_WORDS])
const BANK = setOf(BANK_WORDS)
const SWISS_PLACE = setOf(fold(SWISS_PLACES).split(' '))
const PLACE_ABROAD = setOf(PLACES_ABROAD)
const PLACE = new Set([...SWISS_PLACE, ...PLACE_ABROAD])
const SHOP = setOf(SHOP_WORDS)
const EXPLAINED = setOf([...ARTICLES, ...COMPANY_WORDS, ...BILL_WORDS, ...BANK_WORDS])

/** What can still be meant when the text names an own account. */
const OWN_MONEY = new Set(['invested', 'fees', 'cash'])
/** Whoever works in one of these gives it a name of their own: "Restaurant Sunrise", "Hotel Allianz". */
const TRADES = new Set([
  'restaurants', 'personal-care', 'health', 'groceries.bakery', 'groceries.butcher', 'groceries.kiosk', 'car.parking', 'travel.hotel', 'car.service', 'gifts.flowers', 'household.repairs', 'housing.repairs', 'shopping.clothes', 'leisure.gym', 'leisure.cinema', 'transport.taxi',
])
const isTrade = (category: CategoryKey) => TRADES.has(category) || TRADES.has(mainOf(category))

/** The rules, one by one. All of them look at one text, so they share it. */
class Rules {
  /** From this word on the text is a person's name. */
  private readonly person: number

  constructor(private readonly text: Reading, private readonly matches: readonly Candidate[]) {
    this.person = this.whereThePersonStarts()
  }

  weigh(): Weighed {
    const isPerson = this.person < Infinity
    const kept = this.matches.filter((m) => !this.isNotMeant(m)).map((m) => ({ ...m, trust: this.trustIn(m) }))
    return { candidates: kept, shop: kept.filter((m) => m.entry.name !== null && this.isTheShop(m)).sort(better)[0]?.entry.name ?? null, isPerson }
  }

  /** The text is about somebody or something else that only has the same name. */
  private isNotMeant(match: Candidate): boolean {
    if (this.isOtherThanOwnMoney(match) || this.isPaidInAtThePost(match)) return true
    return match.entry.name !== null && (this.belongsToThePerson(match) || this.isSurname(match) || this.isInANote(match) || this.isNameOfABank(match) || this.isNameOfATrade(match))
  }

  private trustIn(match: Candidate): Trust {
    const { trust, name, category } = match.entry
    if (trust === 'ask' || (this.text.isMoved && !OWN_MONEY.has(mainOf(category)))) return 'ask'
    const isSure = name === null ? this.isSureWord(match) : this.isSureName(match)
    return isSure ? 'sure' : 'ask'
  }

  /** "Shell" on a transfer and "Denner" wherever a person can be paid are likely the shop. "Shell AG" and "Denner Aarau" surely are. */
  private isSureName(match: Candidate): boolean {
    const { isTransfer, isBetweenPeople } = this.text
    if (this.person < Infinity && isOneWord(match)) return false
    if (match.entry.trust === 'sure') return true
    if (match.entry.trust === 'surname' && !isOneWord(match)) return true
    return this.isFirst(match) && (!(match.entry.trust === 'surname' ? isBetweenPeople : isTransfer) || this.hasSignOfAShop(match))
  }
  /** What stands behind the name of a shop, and never behind that of a person: a company, a branch number, a place. Florence and Paris are also given names. */
  private hasSignOfAShop({ end, entry }: Candidate): boolean {
    const next = this.text.tokens[end]
    if (this.text.isCompany) return true
    if (!next) return false
    return /^\d{3,}$/.test(next) || SWISS_PLACE.has(next) || SHOP.has(next) || SHOP_ENDINGS.test(next) || STREETS.test(next)
      || this.matches.some((m) => m.start === end && m.entry.name === null && mainOf(m.entry.category) === mainOf(entry.category))
  }

  /** "Physiotherapie Anna Muster" is one, "Anna Muster Physiotherapie" can be a note. */
  private isSureWord(match: Candidate): boolean {
    const { isTransfer, isTwint, isTo, isCompany, isBetweenPeople } = this.text
    if (match.start >= this.person) return false
    if (match.entry.trust === 'purchase' && (isTransfer || this.person < Infinity)) return false
    if (match.entry.trust === 'surname' && (this.isInFrontOfAComma(match) || (isBetweenPeople && !(this.isFirst(match) && this.hasSignOfAShop(match))))) return false
    // "Xhevahire Taxi"
    if (isBetweenPeople && !isCompany && isOneWord(match) && isTrade(match.entry.category) && this.isPlainWord(match.start - 1)) return false
    if (mainOf(match.entry.category) === 'income' && (isTwint || (isBetweenPeople && !isCompany && !this.isNameOfAShop(match.start - 1) && this.isPlainWord(match.start - 1)))) return false
    return !isTo || isCompany || this.isFirst(match)
  }

  /** Whose name the row gets. A shop that is only proposed is still that shop, unless its name is a word that says something else here. */
  private isTheShop(match: Candidate): boolean {
    return match.trust === 'sure' || (this.person === Infinity && this.isFirst(match) && !(match.entry.trust === 'ask' && this.hasPlainWordBeside(match)))
  }

  // Who is paid

  private whereThePersonStarts(): number {
    const { text } = this
    if (text.isSent) return text.first
    for (let i = text.first; i < text.tokens.length; i++) {
      if (this.isFirstName(i)) {
        if (text.gaps[i]!.includes(',') && i > text.first && i - text.first <= 3) return text.first
        if (i === text.first && this.isNameOfAShop(i + 1)) return i
        if (text.isBetweenPeople && !text.isCompany) return i
      }
      if (text.isBetweenPeople && !this.isPartOfAPhrase(i) && (TITLE.has(text.tokens[i]!) || text.initials[i])) return i
    }
    return this.matches.some((m) => m.entry.name !== null && this.isSurname(m)) ? text.first : Infinity
  }
  private belongsToThePerson({ start }: Candidate): boolean {
    return start >= this.person
  }
  /** Jona is also a town, so "Coop Jona" is a shop. */
  private isFirstName(i: number): boolean {
    const word = this.text.tokens[i]!
    if (!NAMES.has(word) || this.isPartOfAPhrase(i)) return false
    return !(PLACE.has(word) && this.matches.some((m) => m.end === i && m.entry.name !== null && m.entry.trust !== 'surname'))
  }

  /** A given name beside it makes any shop a surname. For names people really have, a comma or an initial is enough. */
  private isSurname(match: Candidate): boolean {
    const { text } = this
    if (!isOneWord(match) || text.isCompany) return false
    if (match.start > text.first && this.isFirstName(match.start - 1)) return true
    if (this.isFirstName(match.end) && (text.isBetweenPeople || (match.entry.trust === 'surname' && !SWISS_PLACE.has(text.tokens[match.end]!)))) return true
    if (text.isBetweenPeople && this.isHalfOfADoubleName(match)) return true
    return (match.entry.trust === 'surname' || match.entry.trust === 'ask') && (this.isInFrontOfAComma(match) || (text.isBetweenPeople && this.hasInitialBeside(match)))
  }
  /** "Sprüngli, Corsin Andri", also "Denner, Verona" */
  private isInFrontOfAComma({ start, end }: Candidate): boolean {
    const { first, gaps, tokens } = this.text
    return start === first && (gaps[end]?.includes(',') ?? false) && (this.isPlainWord(end) || PLACE_ABROAD.has(tokens[end]!))
  }
  /** "Landi X." and "A. Denner" */
  private hasInitialBeside({ start, end }: Candidate): boolean {
    const { tokens, gaps, first } = this.text
    return /^[A-Z]$/.test(tokens[end] ?? '') || (/^[A-Z]$/.test(tokens[start - 1] ?? '') && (start > first || gaps[start]!.startsWith('.')))
  }
  /** "Visana-Roth" */
  private isHalfOfADoubleName({ start, end }: Candidate): boolean {
    const { gaps } = this.text
    return (gaps[start] === '-' && this.isPlainWord(start - 1)) || (gaps[end] === '-' && this.isPlainWord(end))
  }
  private hasPlainWordBeside(match: Candidate): boolean {
    return this.isPlainWord(match.start - 1, match) || this.isPlainWord(match.end, match)
  }
  /** Nothing but a word: no town, no company, nothing the catalogue can explain. */
  private isPlainWord(i: number, beside?: Candidate): boolean {
    const word = this.text.tokens[i]
    if (i < this.text.first || !word || !/^[A-Z]{2,}$/.test(word) || EXPLAINED.has(word) || PLACE.has(word) || SHOP.has(word) || SHOP_ENDINGS.test(word) || STREETS.test(word)) return false
    const explains = (m: Candidate) => !isOneWord(m) || (m.entry.name === null && (m.entry.trust === 'sure' || (beside && mainOf(m.entry.category) === mainOf(beside.entry.category))))
    return !this.matches.some((m) => m.start <= i && i < m.end && explains(m))
  }

  // What stands around a name

  /** The post takes the money, but it is not from the post. */
  private isPaidInAtThePost({ entry }: Candidate): boolean {
    return this.text.isPaidIn && entry.category === 'other.postage'
  }
  private isOtherThanOwnMoney({ entry }: Candidate): boolean {
    return this.text.isOwn && !OWN_MONEY.has(mainOf(entry.category)) && entry.category !== 'income.interest'
  }
  /** "Überweisung Haushalt Migros" */
  private isInANote(match: Candidate): boolean {
    return isOneWord(match) && this.text.isTransfer && !this.isFirst(match)
  }
  private isNameOfABank(match: Candidate): boolean {
    const { tokens } = this.text
    return isOneWord(match) && !OWN_MONEY.has(mainOf(match.entry.category)) && [match.start - 1, match.end].some((i) => BANK.has(tokens[i]!))
  }
  /** "Restaurant Sunrise", "Hotel zum Titlis", "SBB Restaurant". Not "Café Starbucks", which is one, and "Migros Restaurant" is in the catalogue. */
  private isNameOfATrade(match: Candidate): boolean {
    if (!isOneWord(match)) return false
    const before = SMALL.has(this.text.tokens[match.start - 1]!) ? match.start - 1 : match.start
    return this.matches.some(({ entry, start, end }) => entry.name === null && (end === before || start === match.end) && isTrade(entry.category) && mainOf(entry.category) !== mainOf(match.entry.category))
  }

  // Where it stands

  private isFirst({ start }: Match): boolean {
    const { first, tokens } = this.text
    return start <= first || (start === first + 1 && ARTICLE.has(tokens[first]!))
  }
  private isPartOfAPhrase(i: number): boolean {
    return this.matches.some((m) => !isOneWord(m) && m.start <= i && i < m.end)
  }
  private isNameOfAShop(i: number): boolean {
    return this.matches.some((m) => m.start === i && m.entry.name !== null)
  }
}

const isOneWord = ({ start, end }: Match) => end - start === 1

export const weigh = (text: Reading, matches: readonly Candidate[]): Weighed => new Rules(text, matches).weigh()

/** What these words name is what was bought, whoever sold it: "Zalando Geschenkkarte", "Caritas Brocki". */
const BEATS_NAMES = new Set<CategoryKey>(['gifts.gift-cards', 'shopping.second-hand'])
const rank = ({ entry, trust, isPlace }: Candidate) => (trust === 'ask' ? 0 : isPlace ? 2 : 4) + (entry.name !== null ? 1 : trust === 'sure' && BEATS_NAMES.has(entry.category) ? 2 : 0)
/** Sure before proposed, a name before a word, and the longest of them. */
export const better = (a: Candidate, b: Candidate) =>
  rank(b) - rank(a) || b.words.length + b.later.length - a.words.length - a.later.length || b.letters - a.letters || a.start - b.start
