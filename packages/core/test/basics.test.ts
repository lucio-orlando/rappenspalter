import { describe, expect, it } from 'vitest'
import {
  readTyped, addDays, addMonths, cleanMerchant, dayNumber, daysBetween, formatMoney, fromDayNumber, isPlainDate, lastDay, median,
  monthsUpTo, parseAmount, parseDate, seededRandom, shiftMonth, weekday,
} from '../src/index.js'

describe('money', () => {
  it.each([
    ["1'234.50", 123450], ['1’234,50', 123450], ['1.234,50', 123450], ['1,234.50', 123450], ['-12.5', -1250],
    ['12.50-', -1250], ['−4.80', -480], ['CHF 5', 500], ['+3', 300], ['0.29', 29], ['1.15', 115], ['12.345', 1234500],
    ["1'234'567.05", 123456705], ['.5', 50],
  ])('reads %s', (text, value) => expect(parseAmount(text)).toBe(value))
  it.each(['', 'abc', '1.2.3x', '12.3456', '--5'])('refuses "%s"', (text) => expect(parseAmount(text)).toBeNull())
  it('formats the Swiss way', () => {
    expect(formatMoney(123450, { rappen: true })).toBe('CHF 1’234.50')
    expect(formatMoney(-123450)).toBe('CHF −1’235')
    expect(formatMoney(-5, { rappen: true })).toBe('CHF −0.05')
    expect(formatMoney(-40)).toBe('CHF 0')
    expect(formatMoney(1234567890, { rappen: true, plus: true, bare: true })).toBe('+12’345’678.90')
  })
  it('keeps medians whole', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2])).toBe(2)
    expect(median([])).toBe(0)
  })
})

describe('dates', () => {
  it('agrees with the platform calendar for 60 years', () => {
    for (let n = 0; n < 22000; n++) {
      const iso = new Date(n * 86400000).toISOString().slice(0, 10)
      expect(fromDayNumber(n)).toBe(iso)
      expect(dayNumber(iso)).toBe(n)
    }
  })
  it('handles month ends', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28')
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1)
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(monthsUpTo('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
    expect(lastDay('2028-02')).toBe('2028-02-29')
    expect(weekday('2026-12-21')).toBe(0)
  })
  it('refuses dates that do not exist', () => {
    expect(isPlainDate('2026-02-30')).toBe(false)
    expect(parseDate('31.04.2026', 'DD.MM.YYYY')).toBeNull()
    expect(parseDate('3.4.26', 'DD.MM.YY')).toBe('2026-04-03')
    expect(parseDate('2026-04-03T10:11:12', 'YYYY-MM-DD')).toBe('2026-04-03')
  })
})

it('random numbers repeat for the same seed', () => {
  const a = seededRandom(7), b = seededRandom(7)
  expect([a(), a(), a()]).toEqual([b(), b(), b()])
})

describe('merchant names', () => {
  it.each([
    ['MIGROS M LENZBURG 4412', 'Migros'],
    ['Kauf/Dienstleistung vom 03.11.2026 Karte Nr. XXXX XXXX XXXX 1234 COOP-4412 AARAU', 'Coop'],
    ['MIGROS TAKE AWAY AARAU', 'Migros Restaurant'],
    ['TWINT Zahlung BLUMEN ROSENGARTEN AARAU', 'Blumen Rosengarten'],
    ['SumUp *Kafi Freiraum 12.11.2026 08:14 Terminal 99812', 'Kafi Freiraum'],
    ['PAYPAL *STEAMGAMES', 'Steam'],
    ['SUMUP *MARKTSTAND BIO 22.11.', 'Marktstand Bio'],
    ['SALAER HOLZBAU WEBER AG', 'Holzbau Weber AG'],
    ['COOP CITY AARAU 0091', 'Coop City'],
    ['NETFLIX.COM 866-579-7172', 'Netflix'],
    ['4444 5555 6666 7777', 'Unknown'],
  ])('%s is %s', (raw, name) => expect(cleanMerchant(raw).name).toBe(name))
  it('gives the same key for the same shop in different branches', () => {
    expect(cleanMerchant('MIGROS M LENZBURG 4412').key).toBe(cleanMerchant('Migros MM Aarau 0021').key)
  })
  it('never keeps a card number', () => {
    expect(cleanMerchant('BUCHLADEN 5123 45XX XXXX 9988').name).not.toMatch(/\d{4}/)
    expect(cleanMerchant('BUCHLADEN 512345******9988').name).toBe('Buchladen')
  })
})

it('knows an amount that is too large from one that cannot be read', () => {
  expect(['20000000', '20’000’000.01', '30 000 000', '-30000000', '9'.repeat(400), 'a lot', '1.234.5', ''].map(readTyped)).toEqual([2_000_000_000, 'too-large', 'too-large', 'too-large', 'too-large', 'unreadable', 123_450, null])
  expect(parseAmount('30000000')).toBeNull()
})
