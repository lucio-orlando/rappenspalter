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

/** The other words for a standard category, and with them every name it has in any language: people mix them. */
const WORDS: ReadonlyMap<string, { other: readonly string[]; all: readonly string[] }> = new Map(standardCategories.map(({ key }) => {
  const other = Object.values(OTHER_WORDS[key] ?? {}).flatMap((words) => words.split(', ')).map(plain)
  return [key, { other, all: [...LANGUAGES.map(([language]) => plain(categoryName(key, language))), ...other] }]
}))

/** Every word that was typed is a whole word in the name. */
const whole = (name: string, query: string) => query.split(' ').every((typed) => name.split(' ').includes(typed))

/** "Tax" means "Taxes" and "child" means "Children". Short words only take an s, or "car" would mean "Care". */
const PLURAL = /^(s|es|x|e|n|en|er|ren)$/
const plural = (name: string, query: string) => query.split(' ').every((typed) => name.split(' ').some((word) => word.startsWith(typed) && (typed.length > 3 ? PLURAL : /^(s|es)?$/).test(word.slice(typed.length))))

/**
 * The ids, the best match first: its name typed in full, a whole word of its name, a whole other word for it, the beginning of its name, the
 * beginning of another word, the name above, and last the middle of a word. A category comes before a subcategory
 * that matches as well; for a category the first word ("Car" of "Car and motorbike") is a full name, and its plural and its own other words are as good as its name.
 */
export function searchCategories(all: readonly CategoryDto[], typed: string, allowed: (category: CategoryDto) => boolean): string[] {
  const query = plain(typed)
  if (!query) return []
  const names = new Map(all.map((c) => [c.id, plain(c.name)]))
  const rank = (c: CategoryDto) => {
    const name = names.get(c.id)!
    const words = WORDS.get(c.key)
    if (name === query || (!c.parentId && name.startsWith(`${query} `))) return -1
    if (whole(name, query) || (!c.parentId && (plural(name, query) || words?.other.some((word) => whole(word, query))))) return 0
    if (words?.all.some((word) => whole(word, query))) return 1
    if (name.startsWith(query)) return 2
    if (begins(name, query)) return 3
    if (words?.all.some((word) => begins(word, query))) return 4
    if (begins(`${names.get(c.parentId ?? '') ?? ''} ${name}`, query)) return 5
    return name.includes(query) ? 6 : null
  }
  return all
    .filter(allowed)
    .flatMap((c) => {
      const at = rank(c)
      return at === null ? [] : [{ id: c.id, at, part: c.parentId ? 1 : 0, length: c.name.length }]
    })
    .sort((a, b) => a.at - b.at || a.part - b.part || a.length - b.length)
    .map(({ id }) => id)
}
