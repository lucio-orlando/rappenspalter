import { describe, expect, it } from 'vitest'
import { type CategoryDto, type CategoryKey, categoryName, type Language, LANGUAGES, matchesWords, OTHER_WORDS, searchCategories, shownName, standardCategories } from '../src/index.js'

const standard = (language: Language = 'en'): CategoryDto[] => standardCategories.map((c) => ({
  id: c.key, key: c.key, kind: c.kind, parentId: c.parentKey, hidden: false, limit: null, name: shownName({ key: c.key, name: c.name, parentId: c.parentKey }, language),
}))
const part = (parentId: string, name: string, hidden = false): CategoryDto => ({ id: `${parentId}/${name}`, key: `own-${name}`, name, kind: 'FLEXIBLE', parentId, hidden, limit: null })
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
      const list = standardCategories.map((c): CategoryDto => ({ id: c.key, key: c.key, kind: c.kind, parentId: c.parentKey, hidden: false, limit: null, name: categoryName(c.key, language) }))
      for (const c of list) expect([c.name, searchCategories(list, c.name, () => true).includes(c.id)]).toEqual([c.name, true])
    }
  })
  it('puts a name before another word for something', () => {
    // "Benzin" is the name for a German reader.
    expect(find('benzin', standard('de'))[0]).toBe('car.fuel')
  })
  it('puts a name that is typed in full before everything else, also before a category with the word in it', () => {
    expect(find('takeaway')[0]).toBe('restaurants.takeaway')
    expect(find('internet')[0]).toBe('phone-internet.internet')
    // The first word of a category is how people call it.
    expect(find('car')[0]).toBe('car')
    expect(find('restaurants')[0]).toBe('restaurants')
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

/** What people type every day, and what has to come first. A change that moves one of these is noticed here. */
const EVERYDAY: Record<Language, Record<string, CategoryKey>> = {
  en: {
    tax: 'taxes', child: 'children', pet: 'pets', gift: 'gifts', loan: 'loans', fee: 'fees', car: 'car', fuel: 'car.fuel', petrol: 'car.fuel',
    insurance: 'other-insurance', 'health insurance': 'health-insurance', bus: 'transport.bus-tram', hotel: 'travel.hotel', rent: 'housing.rent',
    daycare: 'childcare.nursery', barber: 'personal-care.hairdresser', 'official papers': 'other.official', 'things sold': 'income.sales',
    vet: 'pets.vet', hairdresser: 'personal-care.hairdresser',
  },
  de: {
    bus: 'transport.bus-tram', eis: 'restaurants.sweets', auto: 'car', tank: 'car.fuel', Tankstelle: 'car.fuel', tanken: 'car.fuel', Benzin: 'car.fuel',
    Reifen: 'car.tyres', Pneus: 'car.tyres', Kita: 'childcare.nursery', Halbtax: 'transport-pass.half-fare', Friseur: 'personal-care.hairdresser',
    Versicherungsvergütung: 'income.insurance-refund', Kiosk: 'groceries.kiosk', Steuer: 'taxes', Kind: 'children', Geschenk: 'gifts', Haustier: 'pets',
    Kredit: 'loans', Miete: 'housing.rent', Arzt: 'health.doctor',
  },
  it: {
    benzina: 'car.fuel', tasse: 'taxes', imposte: 'taxes', clinica: 'health.hospital', 'clinica veterinaria': 'pets.vet', film: 'leisure.cinema',
    programmi: 'subscriptions.software', auto: 'car', bus: 'transport.bus-tram', regalo: 'gifts', imposta: 'taxes', figlio: 'children', animale: 'pets', nido: 'childcare.nursery',
    affitto: 'housing.rent', pane: 'groceries.bakery', barbiere: 'personal-care.hairdresser', bancomat: 'cash.withdrawal', medico: 'health.doctor',
    supermercato: 'groceries.supermarket', stipendio: 'income.salary',
  },
  es: {
    gasolina: 'car.fuel', bus: 'transport.bus-tram', regalo: 'gifts', declaración: 'taxes', impuesto: 'taxes', clínica: 'health.hospital',
    'clínica veterinaria': 'pets.vet', películas: 'leisure.cinema', droguería: 'health.drugstore', programas: 'subscriptions.software',
    coche: 'car', alquiler: 'housing.rent', pan: 'groceries.bakery', cajero: 'cash.withdrawal', hijo: 'children', mascota: 'pets',
    médico: 'health.doctor', dentista: 'health.dentist', sueldo: 'income.salary',
  },
  fr: {
    essence: 'car.fuel', impôt: 'taxes', épicerie: 'groceries.supermarket', dépanneur: 'groceries.kiosk', clinique: 'health.hospital',
    'clinique vétérinaire': 'pets.vet', film: 'leisure.cinema', crèche: 'childcare.nursery', voiture: 'car', bus: 'transport.bus-tram',
    cadeau: 'gifts', animal: 'pets', enfant: 'children', loyer: 'housing.rent', pain: 'groceries.bakery', coiffeur: 'personal-care.hairdresser',
    bancomat: 'cash.withdrawal', médecin: 'health.doctor', salaire: 'income.salary',
  },
}

describe('everyday searches', () => {
  it.each(Object.entries(EVERYDAY))('give the expected category first in %s', (language, searches) => {
    const list = standard(language as Language)
    const got = Object.keys(searches).map((typed) => [typed, find(typed, list)[0] ?? null])
    expect(got).toEqual(Object.entries(searches))
  })
  it('keeps no other word that only repeats a name', () => {
    const repeats = standardCategories.flatMap(({ key }) => {
      const names = LANGUAGES.map(([language]) => categoryName(key, language).toLowerCase().split(/[^\p{L}\p{N}]+/u))
      return Object.values(OTHER_WORDS[key] ?? {}).flatMap((words) => words.split(', ')).filter((word) => names.some((name) => word.toLowerCase().split(/[^\p{L}\p{N}]+/u).every((w) => name.includes(w)))).map((word) => `${key}: ${word}`)
    })
    expect(repeats).toEqual([])
  })
})

describe('searching a list', () => {
  it('takes the beginnings of words in any order, without accents', () => {
    expect(matchesWords('Bäckerei Zürich Restaurants', 'zur back')).toBe(true)
    expect(matchesWords('Bäckerei Zürich Restaurants', 'erei')).toBe(false)
    expect(matchesWords('Bäckerei Zürich Restaurants', 'zur migros')).toBe(false)
  })
})
