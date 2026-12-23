import { describe, expect, it } from 'vitest'
import { type CategoryDto, categoryName, LANGUAGES, matchesWords, searchCategories, shownName, standardCategories } from '../src/index.js'

const standard = (language: 'en' | 'de' = 'en'): CategoryDto[] => standardCategories.map((c) => ({
  id: c.key, key: c.key, kind: c.kind, parentId: c.parentKey, hidden: false, name: shownName({ key: c.key, name: c.name, parentId: c.parentKey }, language),
}))
const part = (parentId: string, name: string, hidden = false): CategoryDto => ({ id: `${parentId}/${name}`, key: `own-${name}`, name, kind: 'FLEXIBLE', parentId, hidden })
const all = [...standard(), part('health', 'Zahnärztin')]
const find = (query: string, list = all, allowed: (c: CategoryDto) => boolean = (c) => !c.hidden) => searchCategories(list, query, allowed)

describe('searching a category', () => {
  it('finds the best match first', () => {
    // A name that begins with the word comes before one that only contains it.
    expect(find('insurance')[0]).toBe('income.insurance-refund')
    expect(find('insurance')).toEqual(expect.arrayContaining(['other-insurance', 'health-insurance']))
    expect(find('health insurance')[0]).toBe('health-insurance')
    expect(find('car')[0]).toBe('other-insurance.car')
    expect(find('fuel')[0]).toBe('car.fuel')
  })
  it('finds a subcategory by its own name, and all of them by the name above', () => {
    expect(find('hotel')).toContain('travel.hotel')
    expect(find('pets')).toEqual(expect.arrayContaining(['pets', 'pets.food', 'pets.vet', 'pets.care']))
    expect(find('travel: ho').slice(0, 2)).toContain('travel.hotel')
  })
  it('does not mind capitals, accents and spaces', () => {
    expect(find('  ZAHNARZTI ')).toEqual(['health/Zahnärztin'])
    expect(find('electricite')).toContain('energy.electricity')
  })
  it('finds a part by the other words people have for it, in any language', () => {
    for (const word of ['Benzin', 'tanken', 'fuel', 'petrol', 'essence', 'benzina', 'gasolina']) expect([word, find(word).includes('car.fuel')]).toEqual([word, true])
    for (const [word, key] of [['Kita', 'childcare.nursery'], ['crèche', 'childcare.nursery'], ['Halbtax', 'transport-pass.half-fare'], ['Friseur', 'personal-care.hairdresser']] as const) {
      expect([word, find(word).includes(key)]).toEqual([word, true])
    }
  })
  it('finds every standard category by its name in the language of the person', () => {
    for (const [language] of LANGUAGES) {
      const list = standardCategories.map((c): CategoryDto => ({ id: c.key, key: c.key, kind: c.kind, parentId: c.parentKey, hidden: false, name: categoryName(c.key, language) }))
      for (const c of list) expect([c.name, searchCategories(list, c.name, () => true).includes(c.id)]).toEqual([c.name, true])
    }
  })
  it('puts a name before another word for something', () => {
    // "Benzin" is the name for a German reader.
    expect(find('benzin', standard('de'))[0]).toBe('car.fuel')
  })
  it('leaves out what may not be picked', () => {
    expect(find('hotel', all, (c) => c.parentId === null)).toEqual([])
    expect(find('fuel', all, (c) => c.key !== 'car.fuel')).not.toContain('car.fuel')
  })
  it('finds nothing for nonsense or nothing', () => {
    expect([find('qqq'), find('  ')]).toEqual([[], []])
  })
})

describe('searching a list', () => {
  it('takes the beginnings of words in any order, without accents', () => {
    expect(matchesWords('Bäckerei Zürich Restaurants', 'zur back')).toBe(true)
    expect(matchesWords('Bäckerei Zürich Restaurants', 'erei')).toBe(false)
    expect(matchesWords('Bäckerei Zürich Restaurants', 'zur migros')).toBe(false)
  })
})
