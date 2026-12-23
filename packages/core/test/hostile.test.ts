import { describe, expect, it } from 'vitest'
import { cleanMerchant, guessMapping, hintFor, parseAmount, parseCsv, readCsv } from '../src/index.js'

/** Text from a file can be anything. None of it may keep the server busy. */
const took = (work: () => unknown) => {
  const started = performance.now()
  work()
  return performance.now() - started
}
describe('hostile text', () => {
  const nasty = ['X'.repeat(30) + '!', '*'.repeat(5000) + '!', 'XX '.repeat(3000) + '!', '1234 '.repeat(3000) + 'x', ' .'.repeat(5000) + 'a', '.-'.repeat(5000) + 'a', '4444 5555 '.repeat(2000), 'A '.repeat(8000), '1'.repeat(20000)]
  it.each(nasty.map((text) => [`${text.slice(0, 12)}… (${text.length})`, text]))('reads %s in no time', (_, text) => {
    expect(took(() => { cleanMerchant(text); hintFor(text); parseAmount(text) })).toBeLessThan(150)
    expect(took(() => { const file = `Datum;Text;Betrag\n01.12.2026;${text.replaceAll(';', '')};-5.00`; parseCsv(file, guessMapping(file, 'utf-8')); readCsv(text, ';') })).toBeLessThan(150)
  })
  it('still removes masked card numbers', () => {
    for (const text of ['KAFI FREIRAUM XXXX XXXX XXXX 1234', 'KAFI FREIRAUM ****1234', 'KAFI FREIRAUM XX-XX-1234', 'KAFI FREIRAUM 5123**1234']) expect(cleanMerchant(text).name).toBe('Kafi Freiraum')
  })
})
