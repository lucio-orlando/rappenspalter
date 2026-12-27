import { describe, expect, it } from 'vitest'
import {
  cardForBill, dedupeKey, isPlainDate, isMonth, matchTransfers, parseAmount, parseCamt053, type ParsedRow, readCsv, simulate, splitKnown,
} from '../src/index.js'

const row = (date: string, amount: number, text: string, bankRef: string | null = null): ParsedRow => ({ date, amount, text, bankRef, currency: 'CHF' })
const stored = (rows: ParsedRow[]) => rows.map((r) => ({ bankRef: r.bankRef, date: r.date, amount: r.amount, sameFormat: true, dedupeKey: dedupeKey('a', r) }))
const camt = (amount: string, text = 'MIETE') =>
  `<Document><BkToCstmrStmt><Stmt><Ntry><Amt Ccy="CHF">${amount}</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-01</Dt></BookgDt><AddtlNtryInf>${text}</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>`
const read = (...of: Parameters<typeof camt>) => parseCamt053(camt(...of))[0]!

describe('camt.053 as banks really write it', () => {
  it('reads amounts as decimals, never as thousands', () => {
    expect(['12.500', '1234.5', '100', '0.05', '.5', '+7.00', '1000000.00'].map((a) => read(a).rows[0]?.amount)).toEqual([-1250, -123450, -10000, -5, -50, -700, -100000000])
  })
  it('leaves out amounts that are not whole Rappen or not numbers', () => {
    for (const amount of ['1.234', '1,50', "1'000.00", 'abc', '99999999999']) expect(read(amount)).toMatchObject({ rows: [], skipped: 1 })
  })
  it('reads letters written as numbers', () => {
    expect(read('5', 'B&#228;ckerei &amp; Caf&#xe9;').rows[0]!.text).toBe('Bäckerei & Café')
  })
})

describe('a reference the bank uses again', () => {
  const rent = ['01', '02', '03'].map((m) => row(`2026-${m}-01`, -258000, 'MIETE', 'RF18'))
  it('does not hide an earlier month', () => {
    expect(splitKnown('a', rent, stored([rent[1]!])).fresh.map((r) => r.date)).toEqual(['2026-01-01', '2026-03-01'])
  })
})

describe('a quote without an end', () => {
  it('does not swallow the rows after it', () => {
    expect(readCsv('a;b\n1;"x\n2;y\n3;"z;z"\n', ';')).toEqual([['a', 'b'], ['1', '"x'], ['2', 'y'], ['3', 'z;z']])
  })
})

describe('card bills', () => {
  it('are not covered by purchases from other seasons', () => {
    const card = { accountId: 'c', purchases: ['2026-01-10', '2026-12-10'] }
    expect(cardForBill({ date: '2026-05-05' }, [card])).toBeNull()
    expect(cardForBill({ date: '2026-02-05' }, [card])).toBe('c')
  })
})

describe('amounts and dates at the edge', () => {
  it('reads five francs flat', () => {
    expect(['5.-', '5.--', '5.—', 'CHF 1’200.-', '-5.-', '5-'].map(parseAmount)).toEqual([500, 500, 500, 120000, -500, -500])
  })
  it('takes dates of this lifetime only', () => {
    expect(['1969-12-31', '1970-01-01', '2099-12-31', '2100-01-01', '0026-12-01'].map(isPlainDate)).toEqual([false, true, true, false, false])
    expect(['0000-01', '2026-13', '2026-12', '9999-12'].map(isMonth)).toEqual([false, false, true, false])
  })
  it('matches a transfer across the turn of the year', () => {
    const t = (id: string, accountId: string, date: string, amount: number) => ({ id, accountId, date, amount, currency: 'CHF', isShop: false, isDecided: false })
    expect(matchTransfers([t('a', '1', '2026-12-30', -100), t('b', '2', '2027-01-02', 100)]).links).toEqual([{ outId: 'a', inId: 'b' }])
  })
})

it('ignores a scenario that names something every object has', () => {
  const base = { months: [{ month: '2026-01', income: {}, categories: { a: 5 }, bills: {} }], bills: {} }
  for (const id of ['__proto__', 'constructor', 'toString']) {
    const changes = [{ type: 'replace-bill', billId: id, amount: 100 }, { type: 'scale-category', categoryId: id, percent: 50 }, { type: 'net-income', sourceId: id, amount: 7 }] as const
    expect(simulate(base, changes, 0).yearlyTotal).toBe(-5)
  }
})
