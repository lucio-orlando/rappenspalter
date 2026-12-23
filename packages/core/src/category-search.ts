import type { CategoryDto } from './dto.js'
import { ideasFor, type Language } from './language.js'

export interface CategoryMatch {
  id: string
  /** A common subcategory that does not exist yet, but would belong here. */
  idea: string | null
}

/** Lower case, without accents, single spaces: "Zahnärztin" and "zahnarztin" are the same word. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Every word that was typed is the beginning of a word in the name. */
const begins = (name: string, query: string) => query.split(' ').every((typed) => name.split(' ').some((word) => word.startsWith(typed)))

/** For lists that are searched while typing: every word begins a word in the text, in any order. */
export const matchesWords = (text: string, typed: string) => begins(plain(text), plain(typed))

/**
 * The best match first. A word such as "fuel" leads to Transport, even if nobody made such a subcategory.
 * The category that exists always comes before the one that would be new.
 */
export function searchCategories(all: readonly CategoryDto[], typed: string, allowed: (category: CategoryDto) => boolean, language: Language = 'en'): CategoryMatch[] {
  const query = plain(typed)
  if (!query) return []
  const names = new Map(all.map((c) => [c.id, plain(c.name)]))
  const rank = (c: CategoryDto) => {
    const name = names.get(c.id)!
    if (name === query) return 0
    if (name.startsWith(query)) return 1
    if (begins(name, query)) return 2
    if (name.includes(query)) return 3
    return begins(`${names.get(c.parentId ?? '') ?? ''} ${name}`, query) ? 4 : null
  }
  const found = all
    .filter(allowed)
    .flatMap((c) => {
      const at = rank(c)
      return at === null ? [] : [{ id: c.id, at, length: c.name.length }]
    })
    .sort((a, b) => a.at - b.at || a.length - b.length)
    .map(({ id }): CategoryMatch => ({ id, idea: null }))
  const ideas = all.filter((c) => !c.parentId && allowed(c)).flatMap((c) => {
    const taken = new Set(all.filter((part) => part.parentId === c.id).map((part) => names.get(part.id)))
    const fitting = ideasFor(c.key, language).filter((idea) => begins(plain(idea), query) && !taken.has(plain(idea)))
    if (fitting.length === 0) return []
    const itself: CategoryMatch[] = found.some((m) => m.id === c.id) ? [] : [{ id: c.id, idea: null }]
    return [...itself, ...fitting.map((idea) => ({ id: c.id, idea }))]
  })
  return [...found, ...ideas]
}
