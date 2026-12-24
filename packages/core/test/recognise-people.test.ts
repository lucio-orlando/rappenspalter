import { describe, expect, it } from 'vitest'
import { cleanMerchant, isShopPayment, recognise } from '../src/index.js'

const names = (text: string) => text.trim().split(/\s+/)
/** Given names as they are in Switzerland. Many are in no list on purpose: the form has to be enough. */
const GIVEN = names(`
  Corsin Livio Seraina Gion Maurus Curdin Ladina Nevio Köbi Vreni Ruedi Käthi Sämi Balz Linard Meret Tabea Jaël Lynn Nando Malin Yael
  Sofia Mia Gianmarco Ilaria Noemi Loris Carmelo Rosaria Concetta Nunzia Ivo Fiorenza Tiziana Ornella Gennaro Pasquale
  Joana Tiago Inês Nuno Rui Gonçalo Conceição Catarina Vítor Cátia Fernanda Duarte Filipa Telmo
  Milica Dragana Snežana Jovana Nemanja Slobodan Arta Besa Blerta Valdrin Shpend Fisnik Kushtrim Liridon Mimoza Xherdan Emir Amra Senad Lejla Davor Teuta
  Emre Kübra Zeynep Yusuf Hüseyin Fatma Mert Selin Tuğba Gökhan Özlem Cem
  Loïc Océane Maëlle Thibault Corentin Capucine Ludivine Anaïs Élodie Gaël Mathis Romane Margaux
  Wojciech Agnieszka Katarzyna Piotr Małgorzata Grzegorz Zbigniew Bożena
  Mai April Juni Vita Florence Verona Paris Zinédine Shpresa Xhevahire Oluwaseun
  Priya Tenzin Oksana Dmytro Yonas Selam Kidane Anna Peter Marco Kevin Sandra`)
/** Surnames people have that are also a shop, a trade or a word. */
const SURNAMES = names(`
  Sprüngli Läderach Dosenbach Denner Rossmann Fielmann Deichmann Breuninger Vorwerk Brolliet Boesner Feldpausch Bucherer Gübelin Türler Kuoni Hornbach Fust Landi Manor
  Volg Benetton Conrad Bindella Hiltl Douglas Payot Candrian Barbier Barbiere Notar Schuhmacher Metzger Beck Bachmann Fischer Bolt Salt Christ Sixt Hertz Marriott Birkenstock Kaya Conad Globus Wolle Miele Swarovski Grab Burger Burgermeister Meininger Fiori Mango Zara Obi Aral Rega Kindle Pathé Kaisin Loro Forno Nike`)
/** Shops nobody is called like. */
const NOBODY = names('SBB Migros Coop Netflix Swisscom Starbucks Ikea Zalando')
/** In every list of given names, so they make a person of any name. */
const LISTED = names('Anna Peter Marco Kevin Sandra Livio Seraina Milica Joana Emre August')
const FORMS: ((first: string, last: string) => string)[] = [
  (f, l) => `TWINT ${f} ${l}`, (f, l) => `TWINT ${l} ${f}`, (f, l) => `TWINT an ${f} ${l}`, (f, l) => `TWINT von ${f} ${l}`, (f, l) => `TWINT Geld gesendet an ${f} ${l}`, (f, l) => `TWINT Zahlung ${f} ${l}`,
  (f, l) => `${l}, ${f}; +41790000000; Belastung UBS TWINT`, (f, l) => `${l}, ${f}; Bahnhofstrasse 1, 5000 Aarau; E-Banking Vergütungsauftrag`, (f, l) => `${l}, ${f}; Bahnhofstrasse 1; Dauerauftrag; Zahlungsgrund: Migros`,
  (f, l) => `Gutschrift ${l} ${f}`, (f, l) => `Gutschrift ${f} ${l}`, (f, l) => `Gutschrift Auftraggeber: ${f} ${l}`, (f, l) => `Gutschrift ${l}, ${f}; Mitteilung: Lohn Babysitter`,
  (f, l) => `E-Banking Auftrag an ${f} ${l}`, (f, l) => `E-Banking Auftrag an ${l} ${f}`, (f, l) => `Belastung E-Banking: ${f} ${l}`, (f, l) => `Dauerauftrag: ${f} ${l}`, (f, l) => `Überweisung an ${f} ${l}`, (f, l) => `Lastschrift ${f} ${l} 5000 Aarau`,
  (f, l) => `Virement à ${f} ${l}`, (f, l) => `Versement de ${f} ${l}`, (f, l) => `Bonifico da ${f} ${l}`, (f, l) => `Paiement TWINT ${f} ${l}`, (f, l) => `Accredito ${f} ${l}`,
  ...['Gutschrift', 'Zahlungseingang', 'Vergütung', 'Bonifico', 'Virement', 'Accredito', 'Zahlung', 'Zahlung UBS TWINT'].flatMap((kind) => [
    (f: string, l: string) => `${l}, ${f}; Bahnhofstrasse 1; 5000 Aarau; ${kind}`, (f: string, l: string) => `${l} ${f}; Bahnhofstrasse 1; 5000 Aarau; ${kind}`, (f: string, l: string) => `${l} ${f}; ${kind}`,
  ]),
  (f, l) => `${l}, ${f} Drita; Bahnhofstrasse 1; 5000 Aarau; CH; Gutschrift; Zahlungsgrund: Lohn`, (f, l) => `${l} ${f} Drita; 5000 Aarau; Gutschrift; Zahlungsgrund: Lohn`, (f, l) => `${l}, ${f} und Peter; Gutschrift`, (f, l) => `${l}, ${f} Drita`,
  (f, l) => `TWINT ${l} ${f[0]}.`, (f, l) => `TWINT ${f[0]}. ${l}`, (f, l) => `TWINT ${l} ${f[0]}`, (f, l) => `TWINT ${f} Drita ${l}`, (f, l) => `TWINT ${f} ${l} Zürich`,
  (f, l) => `To ${f} ${l}`, (f, l) => `From ${f} ${l}`, (f, l) => `Payment to ${f} ${l}`, (f, l) => `Payment from ${f} ${l}`, (f, l) => `Transfer from ${f} ${l}`, (f, l) => `P2P ${f} ${l}`,
]

describe('a person is never sorted by the name', () => {
  it('has enough of them', () => {
    expect(new Set(GIVEN).size).toBeGreaterThanOrEqual(100)
    expect(new Set(SURNAMES).size).toBeGreaterThanOrEqual(40)
  })
  it.each(FORMS.map((form) => [form('Vorname', 'Name'), form] as const))('%s', (_, form) => {
    const texts = GIVEN.flatMap((first) => SURNAMES.map((last) => form(first, last)))
    const sorted = texts.flatMap((text) => [-4500, 4500].filter((amount) => recognise(text, amount)?.trust === 'sure' || isShopPayment(text, amount)).map(() => `${text}: ${recognise(text, 4500)?.category}`))
    expect(sorted.slice(0, 20)).toEqual([])
  })
  it('nor by the name of a shop nobody is called like, when a given name stands beside it', () => {
    const texts = FORMS.slice(0, 8).flatMap((form) => LISTED.flatMap((first) => NOBODY.map((last) => form(first, last))))
    expect(texts.filter((text) => recognise(text, -4500)?.trust === 'sure').slice(0, 20)).toEqual([])
  })
  it('and never becomes the shop of the same name when the given name is known or a comma stands between', () => {
    const shops = new Set(SURNAMES.map((last) => cleanMerchant(`Kauf ${last} Aarau`).key))
    const texts = FORMS.flatMap((form) => (/^Name, /.test(form('Vorname', 'Name')) ? GIVEN : LISTED).flatMap((first) => SURNAMES.map((last) => form(first, last)))).filter((text) => LISTED.some((n) => text.includes(n)) || text.includes(','))
    expect(texts.filter((text) => { const { key } = cleanMerchant(text, -4500); return key.startsWith('*') && shops.has(key) }).slice(0, 20)).toEqual([])
  })
})

describe('the name of a shop that is nobody\'s', () => {
  const SHOPS = names('SBB Migros Coop Netflix Swisscom Starbucks Ikea Zalando Lidl Aldi Digitec Selecta Sunrise Serafe Swica Helsana Spotify')
  const WORDS = names('Ossingen Seon Sihlcity Internet International Festnetz Franchise Automat Gourmessa Europe Payments Mobil Xhevahire Mai Prämie Jona')
  it.each(['TWINT @', 'TWINT Zahlung @', 'E-Banking Auftrag an @', 'Dauerauftrag @', 'Überweisung @', 'eBill @', 'LSV @', 'Zahlung @', '@; 3000 Bern; Zahlung UBS TWINT', '@; 8000 Zürich; Dauerauftrag', '@; Gutschrift'])('%s stays the shop', (form) => {
    const texts = SHOPS.flatMap((shop) => WORDS.map((word) => form.replace('@', `${shop} ${word}`)))
    expect(texts.filter((text) => recognise(text, -4500)?.trust !== 'sure' || !cleanMerchant(text, -4500).key.startsWith('*') || !isShopPayment(text, -4500)).slice(0, 20)).toEqual([])
  })
  it.each([
    'E-Banking Auftrag an SBB CFF FFS', 'TWINT SBB CFF FFS', 'SBB CFF FFS; 3000 Bern; Zahlung UBS TWINT', 'TWINT SBB Mobile', 'SBB Mobile; Zahlung UBS TWINT', 'E-Banking Auftrag an Netflix International B.V.', 'Zahlung Netflix Europe', 'Dauerauftrag Swisscom Internet',
    'eBill Swisscom Festnetz', 'E-Banking Auftrag an Sunrise Internet', 'E-Banking Auftrag an Serafe Radio TV', 'Überweisung Swica Franchise', 'TWINT Selecta Automat', 'TWINT Migros Gourmessa', 'TWINT Mcdonalds Sihlcity', 'TWINT Starbucks Sihlcity', 'TWINT Migros-Filiale',
  ])('%s', (text) => { expect(recognise(text, -4500)?.trust).toBe('sure'); expect(isShopPayment(text, -4500)).toBe(true) })
})

describe('the name of a shop that is also a surname', () => {
  it.each(['TWINT Denner Ossingen', 'TWINT Volg Hettlingen', 'TWINT Landi Seengen', 'Volg Ossingen; Zahlung UBS TWINT', 'E-Banking Auftrag an Denner AG', 'TWINT Manor Filiale Basel', 'TWINT Denner 0412', 'TWINT Sprüngli Paradeplatz', 'TWINT Sprüngli Hauptbahnhof', 'TWINT Landi Tankstelle', 'Landi Genossenschaft; 5000 Aarau; Gutschrift'])(
    '%s is sorted, with a sign of the shop', (text) => expect(recognise(text, -4500)?.trust).toBe('sure'))
  it.each([['TWINT Denner Verona', '*DENNER'], ['E-Banking Auftrag an Volg', '*VOLG'], ['TWINT Landi Xhevahire', '*LANDI'], ['TWINT Fust Xhevahire', '*FUST'], ['Manor Xhevahire; Gutschrift', '*MANOR']])(
    '%s is proposed without one, as that shop', (text, key) => { expect(recognise(text, -4500)?.trust).toBe('ask'); expect(cleanMerchant(text, -4500).key).toBe(key) })
  it.each([['TWINT Denner', '*DENNER'], ['Zahlung Volg', '*VOLG'], ['eBill Fust', '*FUST'], ['Denner; 5000 Aarau; CH; Zahlung UBS TWINT', '*DENNER'], ['Apple Pay Denner Xantner', '*DENNER'], ['Einkauf ZKB Visa Debit Card Nr. xxxx 1234, Landi Seon', '*LANDI']])(
    '%s is sorted, because it stands alone or was paid at a till', (text, key) => { expect(recognise(text, -4500)?.trust).toBe('sure'); expect(cleanMerchant(text, -4500).key).toBe(key) })
  it('is sorted at a till as ever', () => expect(['DENNER', 'VOLG OSSINGEN', 'KAUF LANDI', 'LAEDERACH'].map((t) => recognise(t, -4500)?.trust)).toEqual(Array(4).fill('sure')))
})

describe('a company is not taken for a person', () => {
  it.each([
    'E-Banking Auftrag an Swisscom Schweiz AG', 'E-Banking Auftrag an Helsana Versicherungen', 'TWINT Migros Aarau', 'TWINT Coop Filiale Suhr', 'TWINT Zahlung Dosenbach Shop', 'Denner, Aarau; 5000 Aarau; Zahlung Debitkarte',
    'Dauerauftrag Netflix Abo', 'Überweisung an Swisscom Rechnung Dezember', 'Lastschrift Visana Services AG 3000 Bern', 'TWINT Denner 5000 Aarau', 'Gutschrift Zalando Rückerstattung', 'TWINT Migros Bahnhofstrasse', 'Fielmann AG; 5000 Aarau; E-Banking Vergütungsauftrag',
  ])('%s', (text) => expect(recognise(text, text.startsWith('Gutschrift') ? 4500 : -4500)?.trust).toBe('sure'))
})
