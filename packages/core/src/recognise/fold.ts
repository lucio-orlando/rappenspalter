export const unaccent = (text: string): string => {
  const upper = text.toUpperCase()
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(upper)) return upper
  return upper.normalize('NFD').replace(/\p{M}+/gu, '').replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').replace(/Ø/g, 'O').replace(/Ł/g, 'L')
}
/** "Disney+" is Disney Plus, but "Bau+Hobby" are two words. */
export const spellOut = (text: string): string => text.replace(/([A-Z0-9])\+(?![A-Z0-9])/g, '$1 PLUS ')
/** Capitals, no accents, spaces for signs: how words are written in the catalogue. */
export const fold = (text: string): string => spellOut(unaccent(text)).replace(/[^A-Z0-9]+/g, ' ').trim()
/** Ü, UE and U are the same letter here: ZÜRICH, ZUERICH and ZURICH. */
export const canonical = (folded: string): string => folded.replace(/([AOU])E/g, '$1')
/** A list of words, to look tokens up in. */
export const setOf = (list: readonly string[]): ReadonlySet<string> => new Set(list.map(canonical))
