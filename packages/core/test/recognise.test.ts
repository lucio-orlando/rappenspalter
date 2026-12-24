import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CATALOGUE, canonical, type CategoryKey, chooseCategory, cleanMerchant, fold, isShopPayment, mainOf, recognise, standardCategories } from '../src/index.js'

/** What sorts by itself. Purchases, so money goes out. */
const sorted = (text: string, amount = -1000): CategoryKey | null => {
  const found = recognise(text, amount)
  return found?.trust === 'sure' ? found.category : null
}
const proposed = (text: string, amount = -1000) => {
  const found = recognise(text, amount)
  return found?.trust === 'ask' ? found.category : null
}

describe('the longest pattern decides', () => {
  it.each<[string, CategoryKey | null]>([
    ['UBER *EATS PENDING 8.77', 'restaurants.delivery'], ['UBER *TRIP HELP.UBER.COM', 'transport.taxi'], ['UBR* PENDING.UBER.COM ONE MEMBERSHIP', 'subscriptions.delivery'], ['UBER', null],
    ['MIGROS RESTAURANT AARAU', 'restaurants.restaurant'], ['MIGROS M AARAU 4412', 'groceries.supermarket'], ['MIGROS ONLINE SA', 'groceries.online'], ['COOP 1234 PRONTO SUHR', 'groceries.kiosk'],
    ['COOP PRONTO 4123 AARAU TANKSTELLE', 'car.fuel'], ['SBB MOBILE BERN', 'transport.train'], ['SBB GA 2. KLASSE', 'transport-pass.ga'], ['SBB CONTACT CENTER HALBTAX', 'transport-pass.half-fare'],
    ['H&M 0412 WINTERTHUR', 'shopping.clothes'], ['H & M HOME ZUERICH', 'household.decoration'], ['Disney+ Dublin', 'subscriptions.streaming'], ['APPLE.COM/BILL CORK', 'subscriptions'], ['APPLE STORE R473', 'shopping.electronics'],
    ['MICROSOFT*MICROSOFT 365 MSBILL.INFO', 'subscriptions.software'], ['BAREN TAXI', 'transport.taxi'],
  ])('%s: %s', (text, key) => expect(sorted(text)).toBe(key))
})

describe('letters as banks write them', () => {
  it.each(['Läderach', 'LAEDERACH', 'LADERACH', 'läderach chocolatier'])('%s', (text) => expect(sorted(text)).toBe('restaurants.sweets'))
  it('reads every way to write an umlaut or an accent', () => {
    expect(['Zürich', 'ZUERICH', 'ZURICH'].map((t) => canonical(fold(t)))).toEqual(['ZURICH', 'ZURICH', 'ZURICH'])
    expect(sorted('PATHÉ SUISSE SA')).toBe('leisure.cinema')
    expect(sorted('BA\u0308CKEREI HUG')).toBe('groceries.bakery')
  })
  it('takes whole words only, unless the pattern has a star', () => {
    expect([sorted('SBBQ GRILL'), sorted('COOPERS CONSULTING AG'), sorted('ALDIN IMPORT')]).toEqual([null, null, null])
    expect([sorted('BAECKEREIEN AARGAU'), sorted('BAHNHOFAPOTHEKE CHUR'), sorted('DORFMETZGEREI')]).toEqual(['groceries.bakery', 'health.pharmacy', 'groceries.butcher'])
  })
  it('reads a name that the bank has cut off', () => {
    expect([sorted('KAUF VOM 03.11.2026 INTERDISCOU'), sorted('KARTE 1234 AARAU MIGROS RESTAU')]).toEqual(['shopping.electronics', 'restaurants.restaurant'])
    expect([sorted('ROCHE PHARMA'), sorted('HAUS KINDER'), sorted('SCHNEIDER ELECTRIC')]).toEqual([null, null, null])
  })
})

describe('a named shop and a general word', () => {
  it.each<[string, CategoryKey | null]>([
    ['Mc Donald s Restaurant Sion', 'restaurants.fast-food'], ['KANTONSSPITAL AARAU PARKHAUS', 'car.parking'], ['TECHNORAMA RESTAURANT WINTERTHUR', 'restaurants.restaurant'], ['CAFE MUSEUM BASEL', 'restaurants.coffee'],
    ['BKW ENERGIE STROMRECHNUNG', 'energy.electricity'], ['AXA VERSICHERUNGEN AG MOTORFAHRZEUGVERSICHERUNG', 'other-insurance.car'], ['STVA ZUERICH FAHRZEUGPRUEFUNG', 'car.inspection'],
    ['BAECKEREI PFISTER', 'groceries.bakery'], ['KLARNA*ZALANDO', 'shopping.clothes'], ['KLARNA AB STOCKHOLM', null], ['MIGROS BANK ZUERICH', null], ['SBB PARKPLATZ OLTEN', 'car.parking'], ['GLOBUS REISEN AG', 'travel.package'],
  ])('%s: %s', (text, key) => expect(sorted(text)).toBe(key))
})

describe('payments to and from people', () => {
  it.each([
    'TWINT an Peter Müller Pizza gestern', 'TWINT ZAHLUNG LAURA SPORT', 'TWINT von Luca Tamoil +41 79 123 45 67', 'GELD GESENDET AN PETER MIGROS', 'TWINT GELD EMPFANGEN VON DENNER ANNA', 'MUSTER, PETER;+41790000000; Belastung UBS TWINT',
    'MIGROS, PETER; +41790000000; Belastung UBS TWINT', 'PETER MIGROS-COOP', 'Überweisung an Luan Volg', 'Vergütung an Xhevdet Migros', 'Zahlung an Hans Post', 'TWINT Zahlung an Marco Salt', 'Dauerauftrag Familie Shell',
    'E-Banking Auftrag an Thomas Visana-Roth', 'Virement à Sophie Apple', 'Bonifico a Luca Aldi', 'Revolut To Anna Bar', 'TWINT Cafe, Jean-Pierre Favre', 'Gutschrift Bruno Parking', 'Zahlung an M. Parking', 'TWINT Zahlung MIGROS +41 79 *** ** 12',
  ])('%s sorts nothing', (text) => { expect(sorted(text)).toBeNull(); expect(sorted(text, 1000)).toBeNull() })
  it('are sorted when a sure word stands before the name', () => {
    expect(sorted('TWINT Coiffeur Sandra Aarau')).toBe('personal-care.hairdresser')
    expect(sorted('Überweisung Physiotherapie Anna Muster')).toBe('health.therapy')
  })
  it('do not hide a company that is paid the same way', () => {
    expect(sorted('E-Banking Auftrag an Die Mobiliar')).toBe('other-insurance')
    expect(sorted('Dauerauftrag Livit AG Mietzins')).toBe('housing.rent')
    expect(sorted('TWINT Zahlung an SBB')).toBe('transport.train')
    expect(sorted('Zahlung Franz Carl Weber AG')).toBe('children.toys')
  })
  it('sort nothing by what stands behind a separator', () => {
    expect(recognise('Muster, Peter; Zahlungsgrund: Migros vom Samstag', -500)).toBeNull()
    expect(recognise('Zahlungsgrund: Migros vom Samstag', -500)).toBeNull()
    expect(recognise('Muster Immobilien Verwaltung, Mitteilung: Hotel in Chur', -500)?.category).not.toBe('travel.hotel')
    expect(recognise('Immo Muster AG; Bahnhofstrasse 1; Dauerauftrag; Zahlungsgrund: Restaurant', -500)).toBeNull()
  })
})

describe('short names that are also words', () => {
  it.each<[string, string, CategoryKey]>([['SHELL RUEMLANG 8153', 'E-Banking Auftrag an Shell', 'car.fuel'], ['VOLG KUETTIGEN', 'Zahlung an Volg', 'groceries.supermarket'], ['HOTEL KRONE', 'Dauerauftrag Hotel Krone', 'travel.hotel'], ['KINO REX', 'Vergütung an Kino Rex', 'leisure.cinema']])(
    '%s sorts, %s only proposes', (purchase, transfer, key) => { expect(sorted(purchase)).toBe(key); expect(sorted(transfer)).toBeNull(); expect(proposed(transfer)).toBe(key) })
  it('proposes surnames that are shops', () => expect(['BACHMANN 0123', 'METZGER WORB', 'BECK LUZERN'].map((t) => proposed(t))).toEqual(['groceries.bakery', 'groceries.butcher', 'groceries.bakery']))
})

describe('the direction of the money', () => {
  it.each<[string, number, CategoryKey | null]>([
    ['ZALANDO SE GUTSCHRIFT', 5000, 'shopping.clothes'], ['HELSANA VERSICHERUNGEN AG', 5000, 'health-insurance'], ['HELSANA LEISTUNGSABRECHNUNG', 5000, 'income.insurance-refund'], ['HELSANA LEISTUNGSABRECHNUNG', -5000, 'health-insurance'],
    ['STEUERAMT AARAU RATE', -5000, 'taxes.cantonal'], ['STEUERAMT AARAU', 5000, 'taxes.cantonal'], ['STEUERAMT AARAU RUECKERSTATTUNG', 5000, 'income.tax-refund'],
    ['ARBEITSLOSENKASSE UNIA', 300000, 'income.benefits'], ['ARBEITSLOSENKASSE UNIA', -5000, null], ['PENSIONSKASSE BVG', 200000, 'income.pension'], ['PENSIONSKASSE BVG', -200000, null], ['MIETZINS WOHNUNG 3', 90000, null], ['SWISSQUOTE BANK SA', 90000, 'invested'],
  ])('%s %i: %s', (text, amount, key) => expect(sorted(text, amount)).toBe(key))
  it('proposes income before anything else that is only supposed', () => expect(proposed('AUSGLEICHSKASSE KANTON AARGAU', 200000)).toBe('income.pension'))
  it('proposes what comes in from offices when it goes out', () => expect(proposed('PENSIONSKASSE BVG', -200000)).toBe('income.pension'))
})

describe('money between own accounts', () => {
  it.each([
    'KONTOUEBERTRAG SPARKONTO', 'UEBERTRAG SAEULE 3A', 'DAUERAUFTRAG HAUSHALTSKONTO LEA UND MARCO', 'UBS SWITZERLAND AG SPAREN', 'MIGROS BANK AG SPARKONTO', 'MIGROS BANK LEA BRUNNER', 'POSTFINANCE AG', 'GUTSCHRIFT VON LEA BRUNNER MIETE', 'LEA BRUNNER FERIEN', 'UEBERTRAG FERIEN HOTEL',
    'UEBERTRAG LOHN', 'LOHN LEA', 'BANCOMAT UBS AARAU', 'BARGELDBEZUG', 'KONTOFUEHRUNG', 'CEMBRA MONEY BANK', 'SWISSQUOTE BANK SA', 'VIAC VORSORGE', 'LEA UND MARCO STEUERN', 'LEBENSMITTEL HAUSHALT', 'HYPOTHEK KEY4 MORTGAGE', 'GUTSCHRIFT MARCO KELLER RESTAURANT', 'EINZAHLUNG ZAHNARZT LEA', 'BLUMEN',
    'UEBERWEISUNG FERIEN RESTAURANT', 'UEBERTRAG MIGROS', 'DAUERAUFTRAG APOTHEKE', 'VIREMENT BANQUE MIGROS', 'BONIFICO BANCA MIGROS',
  ])('%s is not a shop', (text) => { expect(isShopPayment(text, -5000)).toBe(false); expect(isShopPayment(text, 5000)).toBe(false) })
  it.each(['MIGROS M AARAU', 'ZALANDO SE BERLIN', 'STEUERAMT AARAU', 'PIZZERIA DA ENZO', 'BAHNHOFAPOTHEKE', 'NETFLIX.COM', 'HELSANA VERSICHERUNGEN AG'])('%s is one', (text) => expect(isShopPayment(text, -5000)).toBe(true))
})

describe('names', () => {
  it.each([['COOP PRONTO SUHR 12', 'Coop Pronto'], ['LAEDERACH BERN', 'Läderach'], ['GALAXUS 1234', 'Digitec Galaxus'], ['STEUERAMT AARAU', 'Tax office'], ['BACHMANN PETER', 'Bachmann Peter'], ['DR. HOFER AARAU', 'Dr. Hofer'], ['GOLDSCHMIEDE HUBER LENZBURG', 'Goldschmiede Huber'], ['TWINT AN PETER MIGROS', 'Peter Migros']])(
    '%s is %s', (text, name) => expect(cleanMerchant(text).name).toBe(name))
  it('gives a proposal or a category, never both', () => {
    expect(cleanMerchant('MIGROS AARAU')).toMatchObject({ category: 'groceries.supermarket', proposal: null })
    expect(cleanMerchant('KAFI FREIRAUM')).toMatchObject({ category: null, proposal: 'restaurants.coffee' })
    expect(cleanMerchant('ATELIERHAUS NORD')).toMatchObject({ category: null, proposal: null })
  })
})

describe('the category that is there', () => {
  const choose = (keys: string[], shopCategory: CategoryKey) => chooseCategory({ merchantId: 'm', amount: -500, text: 'X', shopCategory }, [], new Map(keys.map((k) => [k, k]))).categoryId
  it('falls back from the part to the main and from there to nothing', () => {
    expect(choose(['groceries', 'groceries.bakery'], 'groceries.bakery')).toBe('groceries.bakery')
    expect(choose(['groceries'], 'groceries.bakery')).toBe('groceries')
    expect(choose(['leisure'], 'groceries.bakery')).toBeNull()
  })
})

describe('the catalogue', () => {
  const all = CATALOGUE.flatMap((entry) => entry.words.map((pattern) => ({ entry, pattern })))
  it('is large, and every line has words', () => {
    expect(CATALOGUE.length).toBeGreaterThan(1500)
    expect(CATALOGUE.filter((e) => e.words.length === 0)).toEqual([])
  })
  it('knows only categories that exist', () => {
    const keys = new Set(standardCategories.map((c) => c.key))
    expect(CATALOGUE.filter((e) => !keys.has(e.category))).toEqual([])
  })
  it('has every pattern once, in capitals without accents or signs', () => {
    const seen = new Map<string, string>()
    const twice = all.filter(({ entry, pattern }) => { const key = canonical(pattern), first = seen.get(key); seen.set(key, entry.category); return first !== undefined })
    expect(twice.map((t) => t.pattern)).toEqual([])
    expect(all.filter(({ pattern }) => !/^\*?[A-Z0-9]+( [A-Z0-9]+)*( \+ [A-Z0-9]+( [A-Z0-9]+)*)?\*?$/.test(pattern)).map((t) => t.pattern)).toEqual([])
  })
  it('gives every pattern to its own line', () => {
    const lost = all.filter(({ entry, pattern }) => {
      const found = recognise(pattern.replace(' + ', ' 1234 ').replaceAll('*', ''), entry.category.startsWith('income') ? 1000 : -1000)
      return found?.category !== entry.category || found.name !== entry.name
    })
    expect(lost.map((t) => `${t.pattern}: ${t.entry.category}`)).toEqual([])
  })
})

describe('invented bookings', () => {
  const folder = new URL('./booking-texts/', import.meta.url)
  const texts = readdirSync(folder).flatMap((file) => readFileSync(new URL(file, folder), 'utf8').trim().split('\n').map((line) => line.split('\t') as [text: string, expected: string]))
  // The files have no amounts. Money comes in where the text or the expected category says so.
  const result = texts.map(([text, expected]) => ({ text, expected, got: sorted(text, expected.startsWith('income') || /gutschrift/i.test(text) ? 1000 : -1000) }))
  const toSort = result.filter((r) => r.expected !== 'none')
  const main = (key: string) => mainOf(key as CategoryKey)
  const wrong = toSort.filter((r) => r.got && main(r.got) !== main(r.expected))
  it('stay open when they should', () => expect(result.filter((r) => r.expected === 'none' && r.got)).toEqual([]))
  it('are sorted well enough', () => {
    const right = toSort.filter((r) => r.got === r.expected).length
    const rightMain = toSort.filter((r) => r.got && main(r.got) === main(r.expected)).length
    const percent = (n: number) => `${n} (${((100 * n) / toSort.length).toFixed(1)} %)`
    process.stdout.write(`Invented bookings: ${toSort.length} to sort. Right ${percent(right)}, right main ${percent(rightMain)}, wrong main ${percent(wrong.length)}, left open ${percent(toSort.filter((r) => !r.got).length)}\n`)
    expect(wrong.length / toSort.length, JSON.stringify(wrong, null, 1)).toBeLessThanOrEqual(0.02)
    expect(rightMain / toSort.length).toBeGreaterThanOrEqual(0.85)
    expect(right / toSort.length).toBeGreaterThanOrEqual(0.75)
  })
})

describe('speed', () => {
  it('reads 10 000 texts in less than half a second', () => {
    const texts = CATALOGUE.slice(0, 1000).map((e, i) => `Kauf/Dienstleistung vom 03.11.2026 Karte Nr. XXXX ${i} ${e.words[0]} ZUERICH ${i}`)
    recognise('WARM', -1)
    const started = performance.now()
    for (let i = 0; i < 10; i++) for (const text of texts) recognise(text, -100)
    expect(performance.now() - started).toBeLessThan(500)
  })
  it('gives nothing for nothing, and does not stumble over nonsense', () => {
    expect(['', ' ', ';;;', '*', '---', 'A'.repeat(300), 'A '.repeat(150)].map((t) => recognise(t, -100))).toEqual(Array(7).fill(null))
    const started = performance.now()
    for (const text of ['COOP '.repeat(5000), 'SBB + '.repeat(3000), 'BÄ'.repeat(9000)]) recognise(text, -100)
    expect(performance.now() - started).toBeLessThan(50)
  })
})
