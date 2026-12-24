import type { CategoryKey } from './categories.js'
import { bookingShopKey } from './booking-key.js'
import { lookAt } from './recognise/index.js'
import { namePart, stripNoise } from './recognise/noise.js'

export interface CleanedMerchant {
  /** Stable, for matching. */
  key: string
  /** Readable, for people. */
  name: string
  /** From the catalogue, when the text is clear enough to sort the row. */
  category: CategoryKey | null
  /** From the catalogue, when somebody should look at it first. */
  proposal: CategoryKey | null
}

const PLACES =
  'AARAU|ZURICH|ZUERICH|ZÜRICH|BERN|BASEL|LENZBURG|LUZERN|WINTERTHUR|BADEN|BRUGG|OLTEN|ZUG|GENEVE|LAUSANNE|CHUR|ST\\.? GALLEN|THUN|BIEL|SUHR|BUCHS|MOERIKEN|WASSERAUEN|KUETTIGEN|HAMBURG|BERLIN|SCHWEIZ|SWITZERLAND|CHE|CH'

const TOWN_AT_THE_END = new RegExp(`[ ,]+(?:${PLACES})$`)

const SMALL_WORDS = new Set(['UND', 'AND', 'DER', 'DIE', 'DAS', 'AM', 'IM', 'DE', 'LA', 'LE', 'DU', 'VON', 'OF', 'DA'])
const KEEP_UPPER = new Set(['AG', 'SA', 'SBB', 'ZKB', 'UBS', 'CSS', 'AXA', 'GMBH', 'IWB', 'VBZ'])

const titleCase = (text: string) =>
  text
    .split(' ')
    .map((word, index) => {
      if (KEEP_UPPER.has(word)) return word === 'GMBH' ? 'GmbH' : word
      if (index > 0 && SMALL_WORDS.has(word)) return word.toLowerCase()
      return word.toLowerCase().replace(/(^|[-'’(/&])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    })
    .join(' ')

const toKey = (name: string) => name.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The amount says in which direction the money went: an office that sends bills also pays money back. */
export function cleanMerchant(raw: string, amount?: number): CleanedMerchant {
  const { found, shop } = lookAt(raw, amount)
  const known = { category: found?.trust === 'sure' ? found.category : null, proposal: found?.trust === 'ask' ? found.category : null }
  // The star keeps shops of the catalogue apart from names made of the text, which never contain one. See merchantKeys.
  if (shop) return { key: `*${toKey(shop)}`, name: shop, ...known }

  let text = stripNoise(namePart(raw))
  // Drop a town at the end, but never the whole name.
  for (let i = 0; i < 2; i++) {
    const shorter = text.replace(TOWN_AT_THE_END, '').trim()
    if (shorter.length >= 3) text = shorter
  }
  const name = titleCase(text) || 'Unknown'
  return { key: toKey(name) || 'UNKNOWN', name, ...known }
}

/**
 * The keys a household may know this shop by, the one to use first in front. Rules, bills and history hang on a merchant,
 * so whoever has it from before the catalogue keeps it, under the name it had. A household that started later has the
 * keys with a star: there "Coop" is only Coop, and "Coop Mobile" does not end up in it because it was called so once.
 */
export const merchantKeys = (raw: string, { key }: CleanedMerchant): string[] => [...new Set([bookingShopKey(raw), key.replace('*', ''), key])]
