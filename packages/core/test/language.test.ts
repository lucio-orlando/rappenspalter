import { describe, expect, it } from 'vitest'
import {
  CATEGORIES, CATEGORY_TREE, type CategoryKey, categoryName, type Language, LANGUAGES, mainOf, shopName, shownName, standardCategories, storedName,
} from '../src/index.js'

const languages = LANGUAGES.map(([code]) => code)
const parts = standardCategories.filter((c) => c.parentKey)
const named = (c: { key: string; name: string; parentKey?: string | null }) => ({ key: c.key, name: c.name, parentId: c.parentKey ?? null })
const own = (name: string, parentId: string | null) => ({ key: 'own-1', name, parentId })
/** Lower case, as the database compares names. */
const fold = (name: string) => name.toLowerCase()

describe('the category tree', () => {
  it('has 29 main categories with 182 subcategories, each key once', () => {
    expect([CATEGORY_TREE.length, CATEGORIES.length, parts.length, standardCategories.length]).toEqual([29, 29, 182, 211])
    expect(new Set(standardCategories.map((c) => c.key)).size).toBe(211)
    // None is without parts.
    expect(CATEGORY_TREE.filter((main) => !main.parts.some(Boolean))).toEqual([])
  })
  it('lists the mains first, then the parts with the key and kind of their parent', () => {
    expect(standardCategories.findIndex((c) => c.parentKey)).toBe(29)
    expect(standardCategories.map((c) => c.position)).toEqual(standardCategories.map((_, i) => i))
    expect(standardCategories.find((c) => c.key === 'car.fuel')).toEqual({ key: 'car.fuel', parentKey: 'car', name: 'Fuel', kind: 'FLEXIBLE', position: expect.any(Number) })
    expect([mainOf('car.fuel'), mainOf('car')]).toEqual(['car', 'car'])
  })
  it('has names the api accepts, in every language, each once in its place', () => {
    for (const language of languages) {
      const places = [standardCategories.filter((c) => !c.parentKey), ...CATEGORY_TREE.map((main) => parts.filter((c) => c.parentKey === main.key))]
      for (const place of places) {
        const names = place.map((c) => categoryName(c.key, language))
        for (const name of names) expect([name, name.trim() === name && name.length > 0 && name.length <= 40 && !name.includes('ß')]).toEqual([name, true])
        expect(new Set(names.map(fold)).size, `${language}: ${names.join(', ')}`).toBe(names.length)
      }
    }
  })
  it('never means two categories of one place with one word, whatever the language', () => {
    const places = [standardCategories.filter((c) => !c.parentKey), ...CATEGORY_TREE.map((main) => parts.filter((c) => c.parentKey === main.key))]
    for (const place of places) {
      const meant = new Map<string, CategoryKey>()
      for (const { key } of place) {
        for (const language of languages) {
          const name = fold(categoryName(key, language))
          expect([name, meant.get(name) ?? key]).toEqual([name, key])
          meant.set(name, key)
        }
      }
    }
  })
  it('is translated, apart from words that are the same', () => {
    // Exactly these read the same in German as in English.
    const same = standardCategories.filter((c) => categoryName(c.key, 'de') === c.name).map((c) => c.name)
    expect([...new Set(same)].sort()).toEqual(['Apps', 'Babysitter', 'Bar', 'Bonus', 'Camping', 'ETF', 'Games', 'Gas', 'Hotel', 'Leasing', 'Restaurant', 'Shopping', 'Software', 'Sport', 'Streaming'])
  })
})

describe('names in five languages', () => {
  it('starts with English and calls every language by its own name', () => {
    expect(LANGUAGES).toEqual([['en', 'English'], ['de', 'Deutsch'], ['it', 'Italiano'], ['es', 'Español'], ['fr', 'Français']])
  })
  it('goes back to the same category from every language', () => {
    for (const language of languages) {
      for (const c of standardCategories) {
        const shown = shownName(named(c), language)
        expect(shown).toBe(categoryName(c.key, language))
        expect(storedName({ ...named(c), name: shown }, language)).toBe(c.name)
      }
    }
  })
  it('keeps the translations from before', () => {
    const before: [CategoryKey, Language, string][] = [['groceries', 'de', 'Lebensmittel'], ['transport.train', 'fr', 'Train'], ['car.fuel', 'de', 'Benzin'], ['car.parking', 'de', 'Parkieren'], ['other-insurance.car', 'it', 'Auto'], ['travel.hotel', 'fr', 'Hôtel'], ['invested.pillar-3a', 'es', 'Pilar 3a']]
    for (const [key, language, name] of before) expect(categoryName(key, language)).toBe(name)
  })
  it('translates what was made from a suggestion as it did then, also where the tree says it better now', () => {
    expect([shownName(own('Going out', 'leisure'), 'es'), shownName(own('Lunch at work', 'restaurants'), 'es')]).toEqual(['Salir', 'Almuerzo en el trabajo'])
    expect([categoryName('leisure.going-out', 'es'), categoryName('restaurants.lunch', 'es')]).toEqual(['Salidas', 'Comida en el trabajo'])
  })
  it('leaves a standard category that was renamed as it is written', () => {
    expect(shownName({ key: 'groceries', name: 'Znüni', parentId: null }, 'de')).toBe('Znüni')
    expect(shownName({ key: 'car.fuel', name: 'Parking', parentId: 'car' }, 'de')).toBe('Parking')
    expect(storedName({ key: 'car.fuel', name: 'Sprit', parentId: 'car' }, 'de')).toBe('Sprit')
  })
  it('translates what somebody made from a suggestion by its name, as before', () => {
    expect([shownName(own('Fuel', 'transport'), 'de'), shownName(own('Parking', 'transport'), 'de'), shownName(own('Repairs', 'household'), 'fr')]).toEqual(['Benzin', 'Parkieren', 'Réparations'])
    expect([storedName(own('Benzin', 'transport'), 'de'), storedName(own('Lebensmittel', null), 'de')]).toEqual(['Fuel', 'Groceries'])
    // Only what was known before: a newer word that somebody writes is theirs.
    expect([shownName(own('Charging', 'transport'), 'de'), shownName(own('Pets', null), 'de')]).toEqual(['Charging', 'Pets'])
  })
  it('leaves own names exactly as they are', () => {
    expect([shownName(own('bello', null), 'de'), storedName(own('bello', null), 'fr'), storedName(own('Lebensmittel', null), 'en')]).toEqual(['bello', 'bello', 'Lebensmittel'])
    // A subcategory called like a main category is something of its own.
    expect(shownName(own('Groceries', 'x'), 'de')).toBe('Groceries')
    expect(shownName(own('constructor', null), 'de')).toBe('constructor')
  })
  it('translates what the app itself called a shop, and no brand', () => {
    expect(['Tax office', 'Unknown', 'Migros'].map((name) => shopName(name, 'de'))).toEqual(['Steueramt', 'Unbekannt', 'Migros'])
  })
})
