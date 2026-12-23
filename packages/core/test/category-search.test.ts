import { describe, expect, it } from 'vitest'
import { CATEGORIES, type CategoryDto, matchesWords, searchCategories } from '../src/index.js'

const main = (key: string, name: string, kind: CategoryDto['kind'] = 'FLEXIBLE'): CategoryDto => ({ id: key, key, name, kind, parentId: null, hidden: false })
const part = (parentId: string, name: string, hidden = false): CategoryDto => ({ id: `${parentId}/${name}`, key: `own-${name}`, name, kind: 'FLEXIBLE', parentId, hidden })
const all = [...CATEGORIES.map((c) => main(c.key, c.name, c.kind)), part('travel', 'Hotel'), part('travel', 'Flights'), part('health', 'Zahnärztin')]
const find = (query: string, list = all, allowed: (c: CategoryDto) => boolean = (c) => !c.hidden) => searchCategories(list, query, allowed).map((m) => (m.idea ? `${m.id}+${m.idea}` : m.id))

describe('searching a category', () => {
  it('finds the best match first', () => {
    expect(find('hea')).toEqual(['health', 'health-insurance', 'health/Zahnärztin'])
    expect(find('insurance')).toEqual(['other-insurance', 'health-insurance'])
  })
  it('finds a subcategory by its own name, and all of them by the name above', () => {
    expect(find('hotel')).toEqual(['travel/Hotel'])
    expect(find('travel')).toEqual(['travel', 'travel/Hotel', 'travel/Flights'])
    expect(find('travel: ho')).toEqual(['travel/Hotel'])
  })
  it('does not mind capitals, accents and spaces', () => {
    expect(find('  ZAHNARZ ')).toEqual(['health/Zahnärztin'])
  })
  it('knows where a common thing belongs, the existing category before the new one', () => {
    expect(find('fuel')).toEqual(['transport', 'transport+Fuel'])
    expect(find('repairs')).toEqual(['housing', 'housing+Repairs', 'household', 'household+Repairs'])
  })
  it('does not offer again what is there or was hidden', () => {
    expect(find('fuel', [...all, part('transport', 'fuel', true)])).toEqual([])
  })
  it('leaves out what may not be picked', () => {
    expect(find('hotel', all, (c) => c.parentId === null)).toEqual([])
    expect(find('fuel', all, (c) => c.key !== 'transport')).toEqual([])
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
