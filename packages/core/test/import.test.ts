import { describe, expect, it } from 'vitest'
import {
  cardForBill, chooseCategory, dedupeKey, guessMapping, matchTransfers, parseCamt053, parseCsv, readCsv, splitKnown,
  cleanMerchant, splitsBalance, type CategoryRule, type ParsedRow, type TransferRow,
} from '../src/index.js'

const row = (date: string, amount: number, text: string, bankRef: string | null = null): ParsedRow => ({
  date, amount, text, bankRef, currency: 'CHF',
})
const stored = (rows: ParsedRow[], sameFormat = true) =>
  rows.map((r) => ({ bankRef: r.bankRef, date: r.date, amount: r.amount, dedupeKey: dedupeKey('a', r), sameFormat }))

describe('duplicates', () => {
  const coffee = row('2026-11-03', -480, 'KAFI FREIRAUM AARAU')
  it('keeps two identical coffees on one day', () => {
    expect(splitKnown('a', [coffee, coffee], []).fresh).toHaveLength(2)
    expect(splitKnown('a', [coffee, coffee], stored([coffee])).fresh).toHaveLength(1)
  })
  it('adds nothing for the same file twice', () => {
    const file = [coffee, coffee, row('2026-11-04', -2000, 'COOP AARAU')]
    expect(splitKnown('a', file, stored(file)).fresh).toEqual([])
  })
  it('makes two overlapping exports equal one long export', () => {
    const long = Array.from({ length: 30 }, (_, i) => row(`2026-11-${String((i % 28) + 1).padStart(2, '0')}`, -100 * (i % 3) - 100, 'COOP'))
    const first = long.slice(0, 20), second = long.slice(10)
    const a = splitKnown('a', first, []).fresh
    const b = splitKnown('a', second, stored(a)).fresh
    expect([...a, ...b].map((r) => r.dedupeKey).sort()).toEqual(splitKnown('a', long, []).fresh.map((r) => r.dedupeKey).sort())
  })
  it('trusts the bank reference over the text', () => {
    const one = row('2026-11-03', -480, 'KAFI', 'R1'), two = row('2026-11-03', -480, 'KAFI', 'R2')
    expect(splitKnown('a', [one, two], stored([one])).fresh.map((r) => r.bankRef)).toEqual(['R2'])
    expect(splitKnown('a', [row('2026-11-03', -480, 'Other text', 'R1')], stored([one])).fresh).toEqual([])
  })
  it('recognises rows across formats, with and without reference', () => {
    const camt = row('2026-11-03', -480, 'Kafi Freiraum', 'R1'), csv = row('2026-11-03', -480, 'KAFI FREIRAUM AARAU 99812')
    expect(splitKnown('a', [csv], stored([camt])).fresh).toEqual([])
    expect(splitKnown('a', [camt], stored([csv])).fresh).toEqual([])
    expect(splitKnown('a', [camt, { ...camt, bankRef: 'R2' }], stored([csv])).fresh).toHaveLength(1)
    // The other kind of file has references of its own. Among the same kind, another reference is another booking.
    expect(splitKnown('a', [{ ...camt, bankRef: 'X' }], stored([camt], false)).fresh).toEqual([])
    expect(splitKnown('a', [{ ...camt, bankRef: 'X' }], stored([camt])).fresh).toHaveLength(1)
    // One known row stands for one new one, whichever way it is found.
    expect(splitKnown('a', [{ ...camt, bankRef: 'X' }, camt], stored([camt], false)).fresh.map((r) => r.bankRef)).toEqual(['X'])
  })
})

describe('transfers', () => {
  const t = (id: string, accountId: string, date: string, amount: number, isShop = false): TransferRow => ({
    id, accountId, date, amount, currency: 'CHF', isShop, isDecided: false,
  })
  it('links one clear match within five days', () => {
    expect(matchTransfers([t('1', 'a', '2026-11-01', -50000), t('2', 'b', '2026-11-06', 50000)]).links).toEqual([{ outId: '1', inId: '2' }])
    expect(matchTransfers([t('1', 'a', '2026-11-01', -50000), t('2', 'b', '2026-11-07', 50000)]).links).toEqual([])
    expect(matchTransfers([t('1', 'a', '2026-11-01', -50000), t('2', 'a', '2026-11-01', 50000)]).links).toEqual([])
    expect(matchTransfers([t('1', 'a', '2026-11-01', -50000, true), t('2', 'b', '2026-11-01', 50000)]).links).toEqual([])
  })
  it('asks when there are several candidates', () => {
    const result = matchTransfers([t('1', 'a', '2026-11-01', -50000), t('2', 'b', '2026-11-02', 50000), t('3', 'b', '2026-11-03', 50000)])
    expect(result.links).toEqual([])
    expect(result.unclear).toEqual([{ id: '1', candidateIds: ['2', '3'] }])
  })
  it('links a card bill only when the card covers it', () => {
    const card = { accountId: 'c', purchases: ['2026-10-01', '2026-10-30'] }
    expect(cardForBill({ date: '2026-11-05' }, [card])).toBe('c')
    expect(cardForBill({ date: '2026-09-28' }, [card])).toBeNull()
    expect(cardForBill({ date: '2027-03-05' }, [card])).toBeNull()
    expect(cardForBill({ date: '2026-11-05' }, [])).toBeNull()
    expect(cardForBill({ date: '2026-11-05' }, [card, { ...card, accountId: 'd' }])).toBe('c')
  })
})

describe('categories', () => {
  const ids = new Map([['groceries', 'G'], ['income', 'I']])
  const rule = (id: string, over: Partial<CategoryRule> = {}): CategoryRule => ({
    id, merchantId: 'm', categoryId: id, minAmount: null, maxAmount: null, isIncome: false, createdAt: '1', ...over,
  })
  const migros = { merchantId: 'm', amount: -500, shopCategory: 'groceries' as const }
  it('follows the priority', () => {
    const range = rule('range', { maxAmount: 1000 }), plain = rule('plain', { createdAt: '2' })
    expect(chooseCategory(migros, [plain, range], ids)).toMatchObject({ categoryId: 'range', source: 'RULE_RANGE' })
    expect(chooseCategory({ ...migros, amount: -5000 }, [plain, range], ids)).toMatchObject({ categoryId: 'plain', source: 'RULE' })
    expect(chooseCategory(migros, [], ids)).toMatchObject({ categoryId: 'G', source: 'SHOP' })
    expect(chooseCategory({ ...migros, shopCategory: null }, [], ids)).toMatchObject({ categoryId: null, source: 'NONE' })
  })
  it('knows a salary, and puts a refund in the category of its shop', () => {
    expect(chooseCategory({ merchantId: 'x', amount: 500000, shopCategory: cleanMerchant('Lohn November', 500000).category }, [], ids).categoryId).toBe('I')
    expect(chooseCategory({ ...migros, amount: 900 }, [], ids).categoryId).toBe('G')
  })
  it('checks that splits add up', () => {
    expect(splitsBalance(-1000, [{ amount: -300 }, { amount: -700 }])).toBe(true)
    expect(splitsBalance(-1000, [{ amount: -300 }])).toBe(false)
    expect(splitsBalance(0, [])).toBe(false)
  })
})

describe('csv', () => {
  it('reads quotes, doubled quotes, and line breaks', () => {
    expect(readCsv('a;"b;""c""\nd";e\r\n\r\n1;2;3', ';')).toEqual([['a', 'b;"c"\nd', 'e'], ['1', '2', '3']])
  })
  it('guesses a bank layout with separate columns and a preamble', () => {
    const text = 'Konto;CH00\nZeitraum;November\n\nDatum;Buchungstext;Belastung;Gutschrift;Saldo\n03.11.2026;COOP AARAU;12.50;;100\n04.11.2026;LOHN;;5\'000.00;5100\n;Total;12.50;5000;'
    const mapping = guessMapping(text, 'utf-8')
    expect(mapping).toMatchObject({ delimiter: ';', headerRow: 2, dateColumn: 0, textColumns: [1], dateFormat: 'DD.MM.YYYY', amount: { mode: 'separate', debitColumn: 2, creditColumn: 3 } })
    const parsed = parseCsv(text, mapping)
    expect(parsed.rows.map((r) => r.amount)).toEqual([-1250, 500000])
    expect(parsed.skipped).toBe(1)
  })
  it('turns card purchases into expenses', () => {
    const text = 'Transaction date,Description,Amount,Currency\n2026-11-03,ZALANDO,89.90,CHF\n2026-11-04,IKEA,20.00,CHF\n2026-11-05,PAYMENT RECEIVED,-109.90,CHF'
    const mapping = guessMapping(text, 'utf-8', { isCard: true })
    expect(parseCsv(text, mapping).rows.map((r) => r.amount)).toEqual([-8990, -2000, 10990])
  })
})

describe('camt.053', () => {
  const wrap = (entries: string) =>
    `<?xml version="1.0"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><Stmt><Acct><Id><IBAN>CH93 0076 2011 6238 5295 7</IBAN></Id></Acct>${entries}</Stmt></BkToCstmrStmt></Document>`
  const entry = (amount: string, direction: string, status: string, rest = '') =>
    `<Ntry><Amt Ccy="CHF">${amount}</Amt><CdtDbtInd>${direction}</CdtDbtInd><Sts><Cd>${status}</Cd></Sts><BookgDt><Dt>2026-11-03</Dt></BookgDt>${rest}</Ntry>`
  it('reads booked entries only', () => {
    const [statement] = parseCamt053(wrap(entry('12.50', 'DBIT', 'BOOK', '<AcctSvcrRef>R1</AcctSvcrRef><AddtlNtryInf>Coop &amp; Co</AddtlNtryInf>') + entry('9.00', 'DBIT', 'PDNG')))
    expect(statement).toEqual({ iban: 'CH9300762011623852957', skipped: 1, rows: [{ date: '2026-11-03', amount: -1250, currency: 'CHF', text: 'Coop & Co', bankRef: 'R1' }] })
  })
  it('unbundles a booking when its parts add up', () => {
    const parts = '<AcctSvcrRef>R1</AcctSvcrRef><NtryDtls><TxDtls><Amt Ccy="CHF">4.00</Amt><RltdPties><Cdtr><Nm>A</Nm></Cdtr></RltdPties></TxDtls><TxDtls><Amt Ccy="CHF">6.00</Amt><RltdPties><Cdtr><Pty><Nm>B</Nm></Pty></Cdtr></RltdPties></TxDtls></NtryDtls>'
    expect(parseCamt053(wrap(entry('10.00', 'DBIT', 'BOOK', parts)))[0]!.rows).toMatchObject([
      { amount: -400, text: 'A', bankRef: 'R1/1' }, { amount: -600, text: 'B', bankRef: 'R1/2' },
    ])
    expect(parseCamt053(wrap(entry('11.00', 'DBIT', 'BOOK', parts)))[0]!.rows).toHaveLength(1)
  })
  it('refuses external entities, broken files, and other XML', () => {
    const evil = `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><Document>&e;</Document>`
    expect(() => parseCamt053(evil)).toThrow('unsafe-xml')
    expect(() => parseCamt053('<Document>')).toThrow('broken-xml')
    expect(() => parseCamt053('<Document><A/></Document>')).toThrow('not-camt053')
  })
})
