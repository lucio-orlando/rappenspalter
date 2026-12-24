import { expect, test } from '@playwright/test'
import * as de from '../src/strings/de.ts'
import * as en from '../src/strings/en.ts'
import * as es from '../src/strings/es.ts'
import * as fr from '../src/strings/fr.ts'
import * as it from '../src/strings/it.ts'

/** Every text with its place, functions as they are written. No browser needed. */
function leaves(value: unknown, at = ''): [string, string][] {
  if (typeof value === 'string') return [[at, value]]
  if (typeof value === 'function') return [[at, String(value)]]
  return Object.entries(value as object).flatMap(([key, inner]) => leaves(inner, at ? `${at}.${key}` : key))
}
const english = new Map(leaves(en.t))
/** Really the same word in both languages, a name, or a key on the keyboard. */
const SAME = /^(app|review\.keys\.\d+\.0|import\.title|nav\.import|checkIn\.steps\.import|setup\.routine\.0\.0|setup\.code|login\.password|import\.accountName|categories\.name|tags\.name|whatIf\.saveAs|setup\.steps\.partner|privacy|review\.privacy|bills\.no|bills\.answers\.0|checkIn\.answer\.0|checkIn\.answers\.2\.0|row\.date|import\.accountKind|ahead\.bare|overview\.(flexible|private)|savings\.ideas|savings\.verdict|review\.group|household\.titleFor|rows\.titleIn|review\.keys\.7\.1|mapping\.encodings\.utf-8|bills\.(timelineText|each)|ahead\.chartText|import\.formats)$/

for (const [name, { t }] of Object.entries({ de, it, es, fr: { t: fr.written } })) {
  test(`nothing is left in English: ${name}`, () => {
    const own = leaves(t)
    expect(own.map(([at]) => at)).toEqual([...english.keys()])
    const words = (text: string) => /[a-z]{3}/i.test(text.replace(/\$\{[^}]*\}/g, ''))
    expect(own.filter(([at, text]) => text === english.get(at) && words(text) && !SAME.test(at) && text !== '')).toEqual([])
    expect(own.filter(([at, text]) => text.trim() === '' && english.get(at)!.trim() !== '')).toEqual([])
  })
}

test('each language keeps to its own spelling', () => {
  const all = (t: object) => leaves(t).map(([, text]) => text).join('\n')
  // Swiss German has no ß, and one person is not "Sie".
  expect(all(de.t)).not.toMatch(/ß|\bIhnen\b|\bIhre?n?\b(?! (ladet|seht|sagt|mögt|bekommt|habt))/)
  const questions = leaves(es.t).map(([, text]) => text).filter((text) => !text.includes('=>') && text.length > 1 && text.includes('?'))
  expect(questions.filter((text) => !text.includes('¿'))).toEqual([])
})

test('in French nothing that belongs to a word starts a new line', () => {
  expect(fr.t.overview.usual(170900)).toMatch(/l’habituel\u00a0: /)
  expect(fr.t.review.question).toBe('C’était quoi\u00a0?')
  expect(fr.t.picker.nothing('x')).toContain('«\u00a0x\u00a0»')
})

test('one is not said like many', () => {
  expect([es.t.bills.daysLeft(1), es.t.bills.daysLeft(2)]).toEqual(['Queda 1 día', 'Quedan 2 días'])
  expect([es.t.review.alwaysHint(1), es.t.review.alwaysHint(2)]).toEqual(['También cambia 1 movimiento anterior.', 'También cambian 2 movimientos anteriores.'])
  expect([en.t.import.doneSorted(1, 0), en.t.import.doneSorted(2, 1)]).toEqual(['1 sorted itself.', '2 sorted themselves, 1 transfer found.'])
})

test('dates read as they are written in each language', () => {
  const day = '2026-12-01'
  expect([en, de, it, es, fr].map(({ calendar }) => calendar.dayYear(day).replaceAll('\u00a0', ' '))).toEqual(['1 December 2026', '1. Dezember 2026', '1 dicembre 2026', '1 de diciembre de 2026', '1er décembre 2026'])
  for (const { calendar } of [en, de, it, es, fr]) expect(new Set(Array.from({ length: 12 }, (_, i) => calendar.monthShort(`2026-${String(i + 1).padStart(2, '0')}`))).size).toBe(12)
})
