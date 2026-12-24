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
  Priya Tenzin Oksana Dmytro Yonas Selam Kidane Anna Peter Marco Kevin Sandra`)
/** Surnames that are also a shop, a trade or a word. */
const SURNAMES = names(`
  Sprüngli Läderach Dosenbach Denner Rossmann Fielmann Deichmann Breuninger Vorwerk Brolliet Boesner Feldpausch Bucherer Gübelin Türler Kuoni Hornbach Fust Landi Manor
  Volg Migros Benetton Calida Conrad Bindella Hiltl Douglas Payot Candrian Barbier Barbiere Notar Schuhmacher Metzger Beck Bachmann Fischer Bolt Salt Shell Christ
  Globus Sixt Hertz Marriott Birkenstock Kaya Conad Visana Allianz Weltbild Swarovski`)
const FORMS: ((first: string, last: string) => string)[] = [
  (f, l) => `TWINT ${f} ${l}`, (f, l) => `TWINT ${l} ${f}`, (f, l) => `TWINT an ${f} ${l}`, (f, l) => `TWINT von ${f} ${l}`, (f, l) => `TWINT Geld gesendet an ${f} ${l}`, (f, l) => `TWINT Zahlung ${f} ${l}`,
  (f, l) => `${l}, ${f}; +41790000000; Belastung UBS TWINT`, (f, l) => `${l}, ${f}; Bahnhofstrasse 1, 5000 Aarau; E-Banking Vergütungsauftrag`, (f, l) => `${l}, ${f}; Bahnhofstrasse 1; Dauerauftrag; Zahlungsgrund: Migros`,
  (f, l) => `Gutschrift ${l} ${f}`, (f, l) => `Gutschrift ${f} ${l}`, (f, l) => `Gutschrift Auftraggeber: ${f} ${l}`, (f, l) => `Gutschrift ${l}, ${f}; Mitteilung: Lohn Babysitter`,
  (f, l) => `E-Banking Auftrag an ${f} ${l}`, (f, l) => `E-Banking Auftrag an ${l} ${f}`, (f, l) => `Belastung E-Banking: ${f} ${l}`, (f, l) => `Dauerauftrag: ${f} ${l}`, (f, l) => `Überweisung an ${f} ${l}`, (f, l) => `Lastschrift ${f} ${l} 5000 Aarau`,
  (f, l) => `Virement à ${f} ${l}`, (f, l) => `Versement de ${f} ${l}`, (f, l) => `Bonifico da ${f} ${l}`, (f, l) => `Paiement TWINT ${f} ${l}`, (f, l) => `Accredito ${f} ${l}`,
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
  it('and never becomes the shop of the same name', () => {
    const shops = new Set(SURNAMES.map((last) => cleanMerchant(`Kauf ${last} Aarau`).key))
    const taken = FORMS.flatMap((form) => GIVEN.slice(0, 40).flatMap((first) => SURNAMES.map((last) => form(first, last)))).filter((text) => { const { key } = cleanMerchant(text, -4500); return key.startsWith('*') && shops.has(key) })
    expect(taken.slice(0, 20)).toEqual([])
  })
})

describe('a company is not taken for a person', () => {
  it.each([
    'E-Banking Auftrag an Swisscom Schweiz AG', 'E-Banking Auftrag an Helsana Versicherungen', 'TWINT Migros Aarau', 'TWINT Coop Filiale Suhr', 'TWINT Zahlung Dosenbach Shop', 'Denner, Aarau; 5000 Aarau; Zahlung Debitkarte',
    'Dauerauftrag Netflix Abo', 'Überweisung an Swisscom Rechnung Dezember', 'Lastschrift Visana Services AG 3000 Bern', 'TWINT Denner 5000 Aarau', 'Gutschrift Zalando Rückerstattung', 'TWINT Migros Bahnhofstrasse', 'Fielmann AG; 5000 Aarau; E-Banking Vergütungsauftrag',
  ])('%s', (text) => expect(recognise(text, text.startsWith('Gutschrift') ? 4500 : -4500)?.trust).toBe('sure'))
})
