import { standardCategories } from './categories.js'
import { OTHER_WORDS } from './category-names.js'
import type { CategoryDto } from './dto.js'
import { categoryName, LANGUAGES } from './language.js'

/** Lower case, without accents, single spaces: "Zahnärztin" and "zahnarztin" are the same word. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
/** Every word that was typed is the beginning of a word in the name. */
const begins = (name: string, query: string) => query.split(' ').every((typed) => name.split(' ').some((word) => word.startsWith(typed)))

/** For lists that are searched while typing: every word begins a word in the text, in any order. */
export const matchesWords = (text: string, typed: string) => begins(plain(text), plain(typed))

/** Every name a standard category has in any language, and the other words for it: people mix them. */
const WORDS: ReadonlyMap<string, readonly string[]> = new Map(standardCategories.map(({ key }) => [key, [
  ...LANGUAGES.map(([language]) => categoryName(key, language)),
  ...Object.values(OTHER_WORDS[key] ?? {}).flatMap((words) => words.split(', ')),
].map(plain)]))

/** The ids, the best match first: by its own name, then by the name above, then by another word for it. */
export function searchCategories(all: readonly CategoryDto[], typed: string, allowed: (category: CategoryDto) => boolean): string[] {
  const query = plain(typed)
  if (!query) return []
  const names = new Map(all.map((c) => [c.id, plain(c.name)]))
  const rank = (c: CategoryDto) => {
    const name = names.get(c.id)!
    if (name === query) return 0
    if (name.startsWith(query)) return 1
    if (begins(name, query)) return 2
    if (name.includes(query)) return 3
    if (begins(`${names.get(c.parentId ?? '') ?? ''} ${name}`, query)) return 4
    return WORDS.get(c.key)?.some((word) => begins(word, query)) ? 5 : null
  }
  return all
    .filter(allowed)
    .flatMap((c) => {
      const at = rank(c)
      return at === null ? [] : [{ id: c.id, at, length: c.name.length }]
    })
    .sort((a, b) => a.at - b.at || a.length - b.length)
    .map(({ id }) => id)
}
