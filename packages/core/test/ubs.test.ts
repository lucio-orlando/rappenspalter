import { describe, expect, it } from 'vitest'
import { chooseCategory, cleanMerchant, guessMapping, parseCsv } from '../src/index.js'

// The column names are from a real UBS export. All rows are invented.
const COLUMNS = 'Abschlussdatum;Abschlusszeit;Buchungsdatum;Valutadatum;Währung;Belastung;Gutschrift;Einzelbetrag;Saldo;Transaktions-Nr.;Beschreibung1;Beschreibung2;Beschreibung3;Fussnoten;'
const row = (day: number, out: string, into: string, ...texts: string[]) =>
  `2026-12-0${day};10:11:12;2026-12-1${day};2026-12-2${day};CHF;${out};${into};;1976.55;R${day};${texts.map((t) => `"${t}"`).join(';')};;`
const FILE = [
  'Kontonummer:;0999 00000000.00;', 'Von:;2026-12-01;', 'Bis:;2026-12-31;', 'Bewertet in:;CHF;', '', COLUMNS,
  row(1, '-23.45', '', 'Migros M Aarau;5000 Aarau', '16019999-0 09/28; Zahlung Debitkarte', 'Transaktions-Nr. 9999352TI1234567'),
  row(2, '-18.00', '', 'Buchhandlung Muster;5600 Lenzburg', '16019999-0 09/28; Zahlung Debitkarte', 'Transaktions-Nr. 9999353TI1234599'),
  row(3, '-40.00', '', 'MUSTER, PETER;+41790000000', 'Belastung UBS TWINT', 'Transaktions-Nr. 9999354GK1234599'),
  row(4, '-1800.00', '', 'Immo Muster AG;Bahnhofstrasse 1;5000 Aarau;CH', 'Dauerauftrag', 'Zahlungsgrund: Miete Dezember; Kosten: Kontoführung; Transaktions-Nr. 9999001TO0011111'),
  row(5, '', '5000.00', 'Arbeit AG;8000 Zuerich', 'Salaerzahlung', 'Zahlungsgrund: Dezember; Transaktions-Nr. 9999001ZC0011111'),
].join('\n')

describe('an export from UBS', () => {
  const mapping = guessMapping(FILE, 'utf-8')
  const { rows } = parseCsv(FILE, mapping)

  it('is understood without help', () => {
    expect(mapping).toMatchObject({ dateColumn: 2, dateFormat: 'YYYY-MM-DD', textColumns: [10, 11, 12], amount: { mode: 'separate', debitColumn: 5, creditColumn: 6 }, currencyColumn: 4, referenceColumn: 9 })
    expect(rows.map((r) => [r.date, r.amount, r.bankRef])).toEqual([['2026-12-11', -2345, 'R1'], ['2026-12-12', -1800, 'R2'], ['2026-12-13', -4000, 'R3'], ['2026-12-14', -180000, 'R4'], ['2026-12-15', 500000, 'R5']])
  })

  it('names the shop, never the transaction number, however many descriptions are used', () => {
    const names = ['Migros', 'Buchhandlung Muster', 'Muster, Peter', 'Immo Muster AG', 'Arbeit AG']
    for (const textColumns of [[10], [10, 11], [10, 11, 12]]) expect(parseCsv(FILE, { ...mapping, textColumns }).rows.map((r) => cleanMerchant(r.text).name)).toEqual(names)
  })

  it('keeps the details, so that they can be read and searched', () => {
    expect(rows[3]!.text).toBe('Immo Muster AG; Bahnhofstrasse 1; 5000 Aarau; CH; Dauerauftrag; Zahlungsgrund: Miete Dezember; Kosten: Kontoführung; Transaktions-Nr. 9999001TO0011111')
  })

  it('knows the salary', () => {
    const salary = rows[4]!
    const categories = new Map([['income', 'the income']]) as never
    expect(chooseCategory({ merchantId: 'x', amount: salary.amount, shopCategory: cleanMerchant(salary.text, salary.amount).category }, [], categories)).toMatchObject({ categoryId: 'the income' })
  })
})

describe('the name in a text with several parts', () => {
  it('skips parts that only say how it was paid', () => {
    expect(cleanMerchant('Zahlung Debitkarte; Buchhandlung Muster; 5600 Lenzburg').name).toBe('Buchhandlung Muster')
    expect(cleanMerchant('16019999-0 09/28; Coop-1234 Aarau').name).toBe('Coop')
  })
  it('does not take a shop from the details', () => {
    expect(cleanMerchant('Muster, Peter; Zahlungsgrund: Migros vom Samstag').name).toBe('Muster, Peter')
  })
})

describe('guessing columns', () => {
  const guess = (header: string, cells: string) => guessMapping(`${header}\n${cells}\n${cells}`, 'utf-8')
  it('takes the value date only when there is nothing better', () => {
    expect(guess('Valutadatum;Datum;Text;Betrag', '01.12.2026;02.12.2026;KIOSK;-5.00').dateColumn).toBe(1)
    expect(guess('Valutadatum;Text;Betrag', '01.12.2026;KIOSK;-5.00').dateColumn).toBe(0)
  })
  it('puts the column with the shop or person first', () => {
    expect(guess('Datum;Buchungstext;Empfänger;Betrag', '01.12.2026;Überweisung;Muster AG;-5.00').textColumns).toEqual([2, 1])
  })
  it('reads a card statement with the day of the purchase', () => {
    const m = guess('Kartennummer;Einkaufsdatum;Buchungstext;Branche;Betrag;Originalwährung;Kurs;Währung;Belastung;Gutschrift;Buchung', '9999;01.12.2026;KIOSK AARAU;Kiosk;5.00;CHF;;CHF;5.00;;03.12.2026')
    expect(m).toMatchObject({ dateColumn: 1, textColumns: [2], currencyColumn: 7, amount: { mode: 'separate', debitColumn: 8, creditColumn: 9 } })
  })
})
