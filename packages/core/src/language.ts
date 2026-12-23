import { type CategoryKey, standardCategories } from './categories.js'
import { CATEGORY_NAMES } from './category-names.js'

export type Language = 'en' | 'de' | 'it' | 'es' | 'fr'
/** Each by its own name, so that everybody finds theirs. */
export const LANGUAGES: readonly (readonly [Language, string])[] = [['en', 'English'], ['de', 'Deutsch'], ['it', 'Italiano'], ['es', 'Español'], ['fr', 'Français']]
export const isLanguage = (value: unknown): value is Language => LANGUAGES.some(([code]) => code === value)

type Other = Exclude<Language, 'en'>
type Names = Record<string, Record<Other, string>>
const names = (de: string, it: string, es: string, fr: string): Record<Other, string> => ({ de, it, es, fr })

const ENGLISH: ReadonlyMap<string, string> = new Map(standardCategories.map((c) => [c.key, c.name]))
/** The name of a standard category as it comes, before anybody renames it. */
export const categoryName = (key: CategoryKey, language: Language): string => (language === 'en' ? ENGLISH.get(key)! : CATEGORY_NAMES[key][language])

/** Where the tree says it differently by now. */
const AS_IT_WAS: Partial<Record<CategoryKey, Partial<Record<Other, string>>>> = { 'restaurants.lunch': { es: 'Almuerzo en el trabajo' }, 'leisure.going-out': { es: 'Salir' } }

/**
 * What people made before the tree existed has an own key and may hold the English name of what was suggested then, so
 * it is translated by that name. The list stays as it was: a newer word that somebody writes is theirs.
 */
const byName = (keys: CategoryKey[]): Names => Object.fromEntries(keys.map((key) => [ENGLISH.get(key)!, { ...CATEGORY_NAMES[key], ...AS_IT_WAS[key] }]))
const MAINS = byName([
  'housing', 'health-insurance', 'other-insurance', 'phone-internet', 'energy', 'subscriptions', 'taxes', 'transport-pass', 'groceries', 'restaurants',
  'shopping', 'leisure', 'travel', 'transport', 'health', 'gifts', 'household', 'other', 'income', 'invested',
])
const PARTS = byName([
  'restaurants.restaurant', 'restaurants.takeaway', 'restaurants.lunch', 'shopping.clothes', 'shopping.electronics', 'shopping.books',
  'leisure.sport', 'leisure.culture', 'leisure.going-out', 'travel.hotel', 'travel.flights', 'travel.eating-out', 'car.fuel', 'car.parking',
  'transport.train', 'health.doctor', 'health.pharmacy', 'health.dentist', 'household.furniture', 'household.repairs', 'household.garden',
  'housing.rent', 'housing.extra-costs', 'other-insurance.car', 'other-insurance.home-contents', 'other-insurance.liability',
  'subscriptions.streaming', 'subscriptions.apps', 'subscriptions.newspapers', 'invested.etf', 'invested.shares', 'invested.pillar-3a',
  'income.salary', 'income.child-allowance', 'income.dividends',
])

/** Not brands, but what the app itself calls a kind of shop. */
const SHOP_NAMES: Names = {
  'Federal tax': names('Bundessteuer', 'Imposta federale', 'Impuesto federal', 'Impôt fédéral'),
  'Tax office': names('Steueramt', 'Ufficio imposte', 'Oficina de impuestos', 'Administration fiscale'),
  'SBB travelcard': names('SBB-Abo', 'Abbonamento FFS', 'Abono de la SBB', 'Abonnement CFF'),
  Pharmacy: names('Apotheke', 'Farmacia', 'Farmacia', 'Pharmacie'),
  Electricity: names('Strom', 'Elettricità', 'Electricidad', 'Électricité'),
  Unknown: names('Unbekannt', 'Sconosciuto', 'Desconocido', 'Inconnu'),
}

const translated = (all: Names, name: string, language: Language) => (language !== 'en' && Object.hasOwn(all, name) ? all[name]![language] : name)
const levelOf = (parentId: string | null) => (parentId === null ? MAINS : PARTS)

interface Named {
  key: string
  name: string
  parentId: string | null
}
/**
 * What a person reads. The database keeps the English name of everything the app brought along. As soon as somebody
 * gives a category another name, it is theirs and stays as it is written.
 */
export const shownName = ({ key, name, parentId }: Named, language: Language): string => {
  if (!ENGLISH.has(key)) return translated(levelOf(parentId), name, language)
  return name === ENGLISH.get(key) ? categoryName(key as CategoryKey, language) : name
}
/** What the database keeps when a person writes this. */
export const storedName = ({ key, name, parentId }: Named, language: Language): string => {
  if (language === 'en') return name
  if (ENGLISH.has(key)) return name === categoryName(key as CategoryKey, language) ? ENGLISH.get(key)! : name
  return Object.entries(levelOf(parentId)).find(([, own]) => own[language] === name)?.[0] ?? name
}
export const shopName = (name: string, language: Language): string => translated(SHOP_NAMES, name, language)
