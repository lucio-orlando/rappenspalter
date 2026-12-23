import { describe, expect, it } from 'vitest'
import { type CategoryDto, type CategoryKey, categoryName, LANGUAGES, matchesWords, OTHER_WORDS, searchCategories, shownName, standardCategories } from '../src/index.js'

const standard = (language: 'en' | 'de' = 'en'): CategoryDto[] => standardCategories.map((c) => ({
  id: c.key, key: c.key, kind: c.kind, parentId: c.parentKey, hidden: false, name: shownName({ key: c.key, name: c.name, parentId: c.parentKey }, language),
}))
const part = (parentId: string, name: string, hidden = false): CategoryDto => ({ id: `${parentId}/${name}`, key: `own-${name}`, name, kind: 'FLEXIBLE', parentId, hidden })
const all = [...standard(), part('health', 'Zahnärztin')]
const find = (query: string, list = all, allowed: (c: CategoryDto) => boolean = (c) => !c.hidden) => searchCategories(list, query, allowed)

describe('searching a category', () => {
  it('finds the best match first', () => {
    // At the same rank a category comes before a subcategory.
    expect(find('insurance').slice(0, 2)).toEqual(['other-insurance', 'health-insurance'])
    expect(find('health insurance')[0]).toBe('health-insurance')
    expect(find('car').slice(0, 2)).toEqual(['car', 'other-insurance.car'])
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
  it('puts a whole word before a beginning, and another word before the middle of one', () => {
    const german = standard('de')
    // Not "Bussen", which only begins so.
    expect(find('bus', german)[0]).toBe('transport.bus-tram')
    const ice = find('eis', german)
    expect(ice.indexOf('restaurants.sweets')).toBeLessThan(ice.indexOf('travel'))
    expect(find('auto', german)[0]).toBe('car')
  })
  it('knows the everyday words in Italian, French and Spanish too', () => {
    const used: CategoryKey[] = [
      'housing.rent', 'health-insurance.basic', 'phone-internet.mobile', 'phone-internet.internet', 'energy.electricity', 'subscriptions.streaming',
      'taxes.cantonal', 'transport-pass.half-fare', 'loans.leasing', 'childcare.nursery', 'groceries.supermarket', 'groceries.bakery', 'groceries.butcher',
      'restaurants.restaurant', 'restaurants.takeaway', 'restaurants.coffee', 'restaurants.bar', 'restaurants.fast-food', 'shopping.clothes', 'shopping.shoes',
      'shopping.electronics', 'shopping.books', 'personal-care.hairdresser', 'leisure.gym', 'leisure.cinema', 'travel.hotel', 'travel.flights',
      'transport.train', 'transport.bus-tram', 'car.fuel', 'car.parking', 'car.service', 'health.doctor', 'health.dentist', 'health.pharmacy',
      'pets.vet', 'household.furniture', 'household.diy', 'gifts.flowers', 'cash.withdrawal', 'income.salary',
    ]
    for (const key of used) expect([key, (['it', 'fr', 'es'] as const).filter((language) => !OTHER_WORDS[key]?.[language])]).toEqual([key, []])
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
