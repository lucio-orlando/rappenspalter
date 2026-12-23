import { describe, expect, it } from 'vitest'
import { CATEGORIES, type CategoryDto, ideasFor, LANGUAGES, PART_IDEAS, searchCategories, shopName, shownName, storedName } from '../src/index.js'

const languages = LANGUAGES.map(([code]) => code)

describe('names in five languages', () => {
  it('starts with English and calls every language by its own name', () => {
    expect(LANGUAGES).toEqual([['en', 'English'], ['de', 'Deutsch'], ['it', 'Italiano'], ['es', 'Español'], ['fr', 'Français']])
  })
  it('knows every standard category and every idea, and no two of a level are the same', () => {
    const ideas = [...new Set(Object.values(PART_IDEAS).flat())]
    for (const language of languages) {
      const mains = CATEGORIES.map((c) => shownName({ name: c.name, parentId: null }, language))
      expect(new Set(mains).size, language).toBe(CATEGORIES.length)
      const parts = ideas.map((name) => shownName({ name, parentId: 'x' }, language))
      expect(new Set(parts).size, language).toBe(ideas.length)
      if (language !== 'en') expect(mains.filter((m, i) => m === CATEGORIES[i]!.name && m !== 'Shopping'), language).toEqual([])
    }
  })
  it('goes back to the same category from every language', () => {
    for (const language of languages) {
      for (const { name } of CATEGORIES) expect(storedName({ name: shownName({ name, parentId: null }, language), parentId: null }, language)).toBe(name)
    }
  })
  it('leaves own names exactly as they are', () => {
    expect([shownName({ name: 'bello', parentId: null }, 'de'), storedName({ name: 'bello', parentId: null }, 'fr'), storedName({ name: 'Lebensmittel', parentId: null }, 'en')]).toEqual(['bello', 'bello', 'Lebensmittel'])
    // A subcategory called like a main category is something of its own.
    expect(shownName({ name: 'Groceries', parentId: 'x' }, 'de')).toBe('Groceries')
    expect(shownName({ name: 'constructor', parentId: null }, 'de')).toBe('constructor')
  })
  it('translates what the app itself called a shop, and no brand', () => {
    expect(['Tax office', 'Unknown', 'Migros'].map((name) => shopName(name, 'de'))).toEqual(['Steueramt', 'Unbekannt', 'Migros'])
  })
  it('suggests and finds subcategories in the language of the person', () => {
    expect(ideasFor('transport', 'de')).toEqual(['Benzin', 'Parkieren', 'Zug'])
    const transport: CategoryDto = { id: 't', key: 'transport', name: 'Verkehr', kind: 'FLEXIBLE', parentId: null, hidden: false }
    expect(searchCategories([transport], 'benz', () => true, 'de')).toEqual([{ id: 't', idea: null }, { id: 't', idea: 'Benzin' }])
  })
})
