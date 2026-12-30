import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { canonical, cardPayment, CATALOGUE, type CategoryKey, chooseCategory, cleanMerchant, fold, isShopPayment, mainOf, recognise, standardCategories } from '../src/index.js'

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

describe('a trade in front of a name', () => {
  it.each<[string, CategoryKey | null]>([
    ['RESTAURANT SUNRISE BERN', 'restaurants.restaurant'], ['HOTEL ALLIANZ', 'travel.hotel'], ['HOTEL TITLIS ENGELBERG', 'travel.hotel'], ['SUNRISE KEBAB', 'restaurants.takeaway'], ['SBB RESTAURANT', 'restaurants.restaurant'],
    ['METZGEREI ACKERMANN CH', 'groceries.butcher'], ['COIFFEUR RICARDO CH', 'personal-care.hairdresser'], ['RESTAURANT GREEN CH', 'restaurants.restaurant'], ['CAFE SALT CH', 'restaurants.coffee'], ['PIZZERIA TUTTI CH', 'restaurants.restaurant'],
    ['BAECKEREI SUNRISE', 'groceries.bakery'], ['APOTHEKE CONRAD', 'health.pharmacy'], ['GARAGE JUMBO', 'car.service'],
    ['MIGROS RESTAURANT', 'restaurants.restaurant'], ['COOP RESTAURANT AARAU', 'restaurants.restaurant'], ['CAFE STARBUCKS', 'restaurants.coffee'], ['HOTEL IBIS', 'travel.hotel'],
  ])('%s: %s', (text, key) => expect(sorted(text)).toBe(key))
  it('takes the name of the place, not of the shop', () => expect(['RESTAURANT SUNRISE BERN', 'CAFE STARBUCKS BERN'].map((t) => cleanMerchant(t).name)).toEqual(['Restaurant Sunrise', 'Starbucks']))
  it('reads a domain only with its dot, or in front', () => {
    expect(['PAYPAL *RICARDO.CH ZUG', 'WWW.TUTTI.CH', 'RICARDO CH ZUG', 'BRACK.CH AG'].map((t) => sorted(t))).toEqual(['shopping.second-hand', 'shopping.second-hand', 'shopping.second-hand', 'shopping.online'])
    expect(['BOWLING GREEN CH', 'SALAD GREEN CH', 'JOY EAT CH'].map((t) => recognise(t, -5)?.name ?? null)).toEqual([null, null, null])
  })
  it('knows what is no hospital, no museum and no taxi', () => {
    expect(['HANDY KLINIK ZUERICH', 'HANDYKLINIK', 'SCHUHKLINIK', 'UHRENKLINIK', 'MUSEUMSTRASSE 12 SHOP', 'TAXIDERMIST', 'PARKINGTON', 'FLORISTOTELES', 'SUPERMARKTPLATZ', 'DISNEY STORE PARIS'].map((t) => sorted(t))
      .filter((key) => key && ['health.hospital', 'leisure.museums', 'transport.taxi', 'car.parking', 'gifts.flowers', 'groceries.supermarket', 'subscriptions.streaming'].includes(key))).toEqual([])
    expect(['PRIVATKLINIK AARAU', 'TAXI BERN', 'TAXIZENTRALE BASEL', 'MUSEUMSSHOP', 'FLORISTIK HUBER', 'PARKINGMETER BERN'].map((t) => sorted(t))).toEqual(['health.hospital', 'transport.taxi', 'transport.taxi', 'leisure.museums', 'gifts.flowers', 'car.parking'])
  })
})

describe('a word that says more than the name', () => {
  it.each<[string, CategoryKey]>([
    ['Allianz Suisse Säule 3a', 'invested.pillar-3a'], ['Helvetia Versicherungen Säule 3a', 'invested.pillar-3a'], ['AXA Vorsorge 3a', 'invested.pillar-3a'], ['AXA pilier 3a', 'invested.pillar-3a'], ['Die Mobiliar pilastro 3a', 'invested.pillar-3a'], ['Zahlung an AXA Säule 3a', 'invested.pillar-3a'],
    ['AXA Leben AG', 'other-insurance.life'], ['TPG ABONNEMENT', 'transport-pass.regional'], ['MOBILIS ZONENABO', 'transport-pass.regional'], ['BLS GA', 'transport-pass.ga'], ['BLS HALBTAX', 'transport-pass.half-fare'], ['ZVV ABO', 'transport-pass.regional'], ['AUTOPOSTALE ABBONAMENTO', 'transport-pass.regional'],
    ['KREDITKARTE JAHRESBEITRAG', 'fees.card'], ['JAHRESBEITRAG VISA CLASSIC', 'fees.card'], ['BEARBEITUNGSZUSCHLAG FREMDWAEHRUNG', 'fees.exchange'], ['BEARBEITUNGSZUSCHLAG 1.75%', 'fees.exchange'], ['FREMDWAEHRUNGSZUSCHLAG', 'fees.exchange'], ['FOREIGN CURRENCY SURCHARGE', 'fees.exchange'],
    ['KONDITOREI HUG', 'groceries.bakery'], ['MUSIKSCHULE SUHR', 'children.activities'], ['TAGESSCHULE BERN', 'childcare.after-school'], ['HORT SCHULHAUS TELLI', 'childcare.after-school'],
    ['MOBILIAR', 'other-insurance'], ['MMM AARAU', 'groceries.supermarket'], ['MM SUHR 0123', 'groceries.supermarket'], ['BANCOMAT DEUTSCHE BANK KONSTANZ DEUTSCHLAND', 'cash.abroad'], ['BANKOMAT SPARKASSE FREIBURG DEUTSCHLAND EUR 80', 'cash.abroad'], ['JAHRESGEBUEHR KREDITKARTE', 'fees.card'], ['BANCOMAT BEZUG EUR 100.00', 'cash.abroad'], ['BANCOMAT UBS AARAU EUR', 'cash.withdrawal'],
  ])('%s: %s', (text, key) => expect(sorted(text)).toBe(key))
  it('leaves other passes to whoever sells them', () => expect(sorted('NETFLIX ABO')).toBe('subscriptions.streaming'))
})

describe('general words, card purchases and own accounts, in the languages of the country', () => {
  // A plus is money that came in, a question mark is a proposal, a dash is nothing.
  it.each([
    ['Fiorista Bellinzona', 'gifts.flowers'], ['Idraulico Rossetti Lugano', 'housing.repairs?'], ['Plombier Dupuis', 'housing.repairs?'], ['Elettricista', 'housing.repairs?'],
    ['Salumeria Locarno', 'groceries.butcher'], ['Panetteria-Pasticceria Biasca', 'groceries.bakery'], ['Boulangerie Pâtisserie Nyon', 'groceries.bakery'],
    ['Mercato contadino Bellinzona', 'groceries.market'], ['Marché paysan', 'groceries.market'], ['Olio da riscaldamento', 'energy.heating'], ['Nafta riscaldamento', 'energy.heating'],
    ['Mazout chauffage', 'energy.heating'], ['Impresa di pulizie', 'housing.cleaning-help?'], ['Entreprise de nettoyage', 'housing.cleaning-help?'], ['Reinigungsfirma', 'housing.cleaning-help?'],
    ['Notaio Bianchi Lugano', 'other.legal?'], ['Studio legale', 'other.legal'], ['Funivia Orselina', 'leisure.skiing'], ['Téléphérique Champéry', 'leisure.skiing'],
    ['Télécabine Verbier', 'leisure.skiing'], ['Télésiège', 'leisure.skiing'], ['Régie Duboux loyer', 'housing.rent'], ['Pigione appartamento Immobiliare SA', 'housing.rent'],
    ['Loyer décembre Gérance SA', 'housing.rent'], ['École de cirque Lausanne', 'children.activities'], ['Ecole de musique Morges', 'children.activities'],
    ['Scuola di musica', 'children.activities'], ['Cantine scolaire Renens', 'childcare.after-school'], ['Mensa scolastica Chiasso', 'childcare.after-school'],
    ["Musée d'art billetterie", 'leisure.museums'], ['Zoo Zürich Billetterie', 'leisure.museums'], ['Abbonamento metà-prezzo FFS', 'transport-pass.half-fare'],
    ['Abonnement demi-tarif CFF', 'transport-pass.half-fare'], ['+Interessi conto risparmio', 'income.interest'], ['+Interessi', 'income.interest'], ['+Zinsgutschrift 2026', 'income.interest'],
    ['+Intérêts 2026', 'income.interest'], ['+Interest earned', 'income.interest'], ['Spese gestione conto', 'fees.account'], ['Kontoführung Dezember', 'fees.account'],
    ['Frais de gestion', 'fees.account'], ['Kartenversand', 'fees.card'], ['Kartengebühr', 'fees.card'], ['Bezug Bancomat UBS', 'cash.withdrawal'], ['Revolut Premium plan fee', 'fees.account'],
    ['Neon metal plan', 'fees.account'], ['Trade Kauf Aktien Nestlé', 'invested.shares'], ['Kauf Aktien', 'invested.shares'], ['Achat actions', 'invested.shares'],
    ['Acquisto azioni', 'invested.shares'], ['Buy BTC', 'invested.crypto'], ['Achat Bitcoin', 'invested.crypto?'], ['+Rimborso prestazioni Helsana', 'income.insurance-refund'],
    ['+Leistungsabrechnung CSS', 'income.insurance-refund'], ['+Assura remboursement prestations', 'income.insurance-refund'], ['+Muster AG Bonus Auszahlung', 'income.bonus'],
    ['+Affitto ricevuto appartamento', 'income.rent?'], ['+Miete Wohnung Untermieter', 'income.rent?'], ['+Loyer reçu', 'income.rent?'], ['+Unterstützung Eltern', 'income.family?'],
    ['+Aide parents', 'income.family?'], ['+Aiuto genitori', 'income.family?'], ['+Ricardo Zahlung Verkauf Auszahlung', 'income.sales'], ['+Tutti.ch Verkauf', 'income.sales'],
    ['Zalando Geschenkkarte', 'gifts.gift-cards'], ['Galaxus gift card', 'gifts.gift-cards'], ['Manor bon cadeau', 'gifts.gift-cards'], ['Coop City Gutscheinkarte', 'gifts.gift-cards'],
    ['Buono regalo Migros', 'gifts.gift-cards'], ['Heilsarmee Brockenhaus', 'shopping.second-hand'], ['Caritas Brocki', 'shopping.second-hand'],
    ['Blaues Kreuz Brockenstube', 'shopping.second-hand'], ['CSP brocante', 'shopping.second-hand'], ['AXA Motorfahrzeugprämie', 'other-insurance.car'],
    ['Allianz assurance auto', 'other-insurance.car'], ['Die Mobiliar Autoprämie', 'other-insurance.car'], ['AXA assicurazione auto', 'other-insurance.car'],
    ['Klubschule Migros Englisch', 'education.languages'], ['Ecole-club allemand', 'education.languages'], ['Volkshochschule Italienisch', 'education.languages'],
    ['Swisscom SIM', 'phone-internet.mobile'], ['Sunrise data roaming', 'phone-internet.mobile'], ['Salt Mobile daten', 'phone-internet.mobile'], ['Swisscom Internet', 'phone-internet.internet'],
    ['Bancomat Milano', 'cash.abroad'], ['Prelievo Bancomat Italia', 'cash.abroad'], ['ATM Bangkok THB 2000', 'cash.abroad'], ['Retrait bancomat Lyon France', 'cash.abroad'],
    ['Bancomat UBS Aarau', 'cash.withdrawal'], ['E-Banking Auftrag an Migros Klubschule', 'education.courses'], ['Orchestra Conthey', 'children.clothes'], ['Depot Deko Zürich', 'household.decoration'], ['Depot Dekoration', 'household.decoration'],
    ['7-Eleven Bangkok', 'groceries.kiosk'], ['7-Eleven 4123', 'groceries.kiosk'], ['Grab Singapore', '-'], ['Grab* Ride', 'transport.taxi'], ['Aquatis Lausanne', 'leisure.museums'],
    ['FART Locarno', 'transport.train'], ['Interdiscount Baden', 'shopping.electronics'], ['Musée du Louvre', 'leisure.museums'], ['Musei Vaticani', 'leisure.museums'],
    ['Colosseo Roma', 'leisure.museums'], ['Sagrada Familia', 'leisure.museums'], ['Alhambra Granada', 'leisure.museums'], ['Rijksmuseum', 'leisure.museums'], ['Tour Eiffel', 'leisure.museums'],
    ['Schloss Neuschwanstein', 'leisure.museums'], ['British Museum', 'leisure.museums'], ['Uffizi Firenze', 'leisure.museums'], ['TWINT ZVV Ticket', 'transport.bus-tram'],
    ['TWINT SBB Ticket', 'transport.train'], ['TWINT PubliBike Velo', 'transport.bike-scooter'], ['SBB VELO ABO', 'transport.train'], ['+AXA LEASING RUECKZAHLUNG', 'loans.leasing?'],
    ['KINDERHORT', 'childcare.after-school'], ['TAGESHORT', 'childcare.after-school'], ['HOTEL GARNI SUNRISE', 'travel.hotel'], ['AUSLANDGEBUEHR', 'fees.exchange'],
    ['CSS KUNDENSERVICE', 'health-insurance'], ['BVB ABO', 'transport-pass.regional'], ['Landi Seon Tankstelle', 'car.fuel'], ['+Migros Bank Zinsen', 'income.interest'],
    ['BANCOMAT CHF 100 AARAU', 'cash.withdrawal'], ['BANCOMAT GBP 40 LONDON', 'cash.abroad'], ['VELOKLINIK', '-'], ['PARKPLATZGEBUEHR', 'car.parking'], ['VENENKLINIK', 'health.hospital'],
    ['TWINT Xhevahire Taxi', 'transport.taxi?'], ['TWINT Xhevahire Kino', 'leisure.cinema?'],
    ['Einkauf ZKB Visa Debit Card Nr. xxxx 1234, Denner Seon', 'groceries.supermarket'], ['Einkauf ZKB Visa Debit Card Nr. xxxx 1234, Volg Seon', 'groceries.supermarket'],
    ['Einkauf ZKB Visa Debit Card Nr. xxxx 1234, Landi Seon', 'household.garden'], ['Einkauf ZKB Visa Debit Card Nr. xxxx 1234, Shell Seon', 'car.fuel'],
    ['Einkauf ZKB Maestro Karte Nr. 12345678, Spar Seon', 'groceries.supermarket'], ['ZKB Visa Debit Card, Spar Seon', 'groceries.supermarket'],
    ['Einkauf UBS Visa Debit Denner Seon', 'groceries.supermarket'], ['KARTENZAHLUNG RAIFFEISEN DENNER SEON', 'groceries.supermarket'],
    ['Achat Carte Débit BCV Manor Genève', 'shopping.department-store'], ['Apple Pay Denner Seon', 'groceries.supermarket'], ['Google Pay Volg Seon', 'groceries.supermarket'],
    ['Samsung Pay Landi Xantner', 'household.garden'], ['TWINT Denner', 'groceries.supermarket'], ['TWINT Volg', 'groceries.supermarket'],
    ['Denner; 5000 Aarau; CH; Zahlung UBS TWINT', 'groceries.supermarket'], ['eBill Fust', 'household.appliances'], ['LSV Hetzner', 'subscriptions.software'],
    ['Zahlung Sixt Mietwagen', 'travel.rental-car'], ['TWINT Thalia Bücher', 'shopping.books'], ['E-Banking Auftrag an Volg', 'groceries.supermarket?'],
    ['TWINT Denner Xhevahire', 'groceries.supermarket?'], ['TWINT Volg Verona', 'groceries.supermarket?'], ['TWINT Löwen Apotheke', 'health.pharmacy'],
    ['Zahlung Limmat Apotheke', 'health.pharmacy'], ['TWINT Seeblick Restaurant', 'restaurants.restaurant'], ['eBill Aare Zahnarzt', 'health.dentist'], ['TWINT Zentral Garage', 'car.service'],
    ['TWINT Sonnen Bäckerei', 'groceries.bakery'], ['TWINT Central Pharmacie', 'health.pharmacy'], ['TWINT Lago Farmacia', 'health.pharmacy'],
    ['TWINT Bellavista Ristorante', 'restaurants.restaurant'], ['TWINT Dorf Drogerie', 'health.drugstore'], ['TWINT Dorf Metzgerei', 'groceries.butcher'],
    ['Garage Huber AG; Industriestrasse 7; 5034 Suhr; E-Banking Vergütungsauftrag', 'car.service'], ['TWINT Xhevahire Pizza', 'restaurants.takeaway?'], ['TWINT Xhevahire Taxi', 'transport.taxi?'],
    ['BANCOMAT AKB AARAU UEBERTRAG SPARKONTO', '-'], ['Einzahlung Karte Postomat Lenzburg auf Sparkonto', '-'], ['UBS Bancomat Uebertrag auf Konto Sparen', '-'],
    ['Bancomat versement compte épargne', '-'], ['Lastschrift Migros Bank Kreditkarte Cumulus Saldo', '-'], ['LSV Cembra Kreditkarte Abrechnung', '-'],
    ['Paiement carte de crédit solde Viseca', '-'], ['Bezug Bancomat AKB Aarau', 'cash.withdrawal'], ['Bezug Bancomat Aarau Privatkonto', 'cash.withdrawal'],
    ['+SVA Aargau Kinderzulagen', 'income.child-allowance'], ['+Ausgleichskasse Zürich Familienzulagen', 'income.child-allowance'],
    ['+Caisse de compensation allocations familiales', 'income.child-allowance'], ['+Cassa di compensazione assegni familiari', 'income.child-allowance'],
    ['+SVA Aargau AHV/IV Kinderzulagen', 'income.child-allowance'], ['+SVA Zürich AHV Rente', 'income.pension'], ['+Caisse de compensation rente AVS', 'income.pension'],
    ['+Ausgleichskasse AHV', 'income.pension'], ['+Unia Arbeitslosenkasse', 'income.benefits'], ['+Syna Arbeitslosenkasse Taggeld', 'income.benefits'],
    ['+Öffentliche Arbeitslosenkasse Kanton Aargau', 'income.benefits'], ['+Caisse de chômage Unia', 'income.benefits'], ['+Cassa disoccupazione', 'income.benefits'],
    ['+Caisse cantonale de chômage', 'income.benefits'], ['+Cassa cantonale di disoccupazione', 'income.benefits'], ['+Caisse cantonale de compensation AVS', 'income.pension'], ['+Cassa cantonale di compensazione AVS', 'income.pension'], ['+Caisse AVS', 'income.pension'],
    ['+Ausgleichskasse Zürich Mutterschaftsentschädigung', 'income.benefits'], ['+SVA Aargau Mutterschaftsentschädigung', 'income.benefits'], ['+Caisse de compensation allocation de maternité', 'income.benefits'],
    ['+Steuerverwaltung Verrechnungssteuer', 'income.tax-refund'], ['+Kantonales Steueramt Aargau Rückerstattung', 'income.tax-refund'],
    ['+Administration fiscale remboursement impôt anticipé', 'income.tax-refund'], ['+Kanton Aargau Besoldung Dezember', 'income.salary'], ['+Honorar Vortrag', 'income.side-job?'],
    ['+Muster AG Bonus 2026', 'income.bonus'], ['Kantonales Steueramt Aargau', 'taxes.cantonal'], ['Steuerverwaltung Kanton Bern', 'taxes.cantonal'],
    ['Service des contributions Neuchâtel', 'taxes.cantonal'], ['Service cantonal des contributions', 'taxes.cantonal'], ['Concordia Prämie', 'health-insurance'],
    ['eBill Concordia Prämien', 'health-insurance'], ['eBill Wingo', 'phone-internet.mobile'], ['Yallo', 'phone-internet.mobile'], ['Salt Mobile AG', 'phone-internet.mobile'],
    ['Wingo Internet', 'phone-internet.internet'], ['SwissPass Halbtax', 'transport-pass.half-fare'], ['SwissPass Halbtax Erneuerung', 'transport-pass.half-fare'],
    ['CH Regionalmedien AG', 'subscriptions.newspapers'], ['Zeitung Abo', 'subscriptions.newspapers'], ['Laboratorium Aarau', 'health.laboratory'], ['Laboratoire médical', 'health.laboratory'],
    ['Einstellplatz Miete', 'housing.rent?'], ['Einstellhallenplatz', 'car.parking?'], ['Einstellplatz Nr. 12', 'car.parking?'], ['Englisch Kurs', 'education.languages'],
    ['Französischkurs Aarau', 'education.languages'], ["Cours d'allemand", 'education.languages'], ['Corso di inglese', 'education.languages'], ['Revolut monthly fee', 'fees.account'],
    ['MONTHLY FEE GYM ONE', 'leisure.gym'], ['PLAN FEE FIT CLUB', '-'], ['Revolut Premium plan fee', 'fees.account'], ['FRAIS DE GESTION IMMEUBLE', '-'], ['PIZZERIA AL FORNO', 'restaurants.restaurant'],
    ['VOLLKASKO', 'other-insurance.car'], ['AXA Casco', 'other-insurance.car'], ['CASCO SHOP HELME', '-'], ['CASCO BAY', '-'], ['RESTAURANT CASCO', 'restaurants.restaurant'],
    ['Allianz RC Auto', 'other-insurance.car'], ['PRIME AUTO CAR WASH', 'car.wash'], ['ORCHESTRA CONTHEY', 'children.clothes'], ['ORCHESTRA DELLA SVIZZERA ITALIANA', '-'],
    ['ORCHESTRA MOZART LUZERN', '-'], ['ORCHESTRA SINFONICA TICINO', '-'], ['NAFTA CLUB', '-'], ['NAFTALI SHOP', '-'], ['Nafta riscaldamento', 'energy.heating'], ['Olio nafta', 'energy.heating'],
    ['AKTIEN BRAUEREI', 'groceries.drinks?'], ['AKTIENMUEHLE BASEL', '-'], ['Kauf Aktien', 'invested.shares'], ['Swissquote Aktien', 'invested.shares'], ['OCCASION USATO AUTOGARAGE', 'car.service'],
    ['Mercatino usato', 'shopping.second-hand'], ['FORNO CAFFE', 'restaurants.coffee'], ['HOTEL ALHAMBRA GRANADA', 'travel.hotel'], ['HOTEL TOUR EIFFEL', 'travel.hotel'],
    ['SCHOENBRUNN HOTEL', 'travel.hotel'], ['LOUVRE HOTELS', 'travel.hotel'], ['RISTORANTE COLOSSEO', 'restaurants.restaurant'], ['+COOP BONUS AUSZAHLUNG', 'groceries.supermarket'],
    ['BVB BASEL', 'transport.bus-tram'], ['BVB TICKET', 'transport.bus-tram'], ['BVB', 'transport.bus-tram'], ['BVB DORTMUND FANSHOP', '-'], ['BVB ABO', 'transport-pass.regional'],
    ['BANCOMAT PORTO RONCO', 'cash.withdrawal'], ['BANCOMAT PORTO CERESIO', 'cash.withdrawal'], ['BANCOMAT PORTO', 'cash.abroad'], ['BANCOMAT COMO', 'cash.abroad'],
    ['+Landi Xhevahire; Lohn Putzen', 'income.salary?'], ['+Landi Xhevahire, Lohn', 'income.salary?'], ['+Landi Lohn Xhevahire', 'income.salary?'], ['+Landi Aarau, Lohn', 'income.salary'], ['+Landi AG; Lohn', 'income.salary'], ['MOBILITY ABO', 'transport.car-sharing'], ['PUBLIBIKE ABO', 'transport.bike-scooter'],
    ['ZVV ABO', 'transport-pass.regional'], ['Grab Malerei', 'housing.repairs?'], ['TWINT Grab Peter', '-'], ['GRAB* A-5XYZ SINGAPORE', 'transport.taxi'], ['GRABTAXI BANGKOK', 'transport.taxi'],
    ['Grab Ride', 'transport.taxi'], ['GRAB BLUMEN AARAU', 'gifts.flowers'], ['FRIEDHOF GRAB UNTERHALT', '-'], ['TWINT Burger Lorik', 'restaurants.fast-food?'],
    ['BURGER HOUSE BERN', 'restaurants.fast-food'], ["OTTO'S SUHR", 'shopping.department-store'], ["TWINT Otto's Suhr", 'shopping.department-store'],
    ['E-Banking Auftrag an Rega Gönnerbeitrag', 'subscriptions.memberships'],
    ['Migros Bank Kreditkarte', '-'], ['LSV Migros Bank Kreditkarte Rechnung', '-'], ['Migros Bank Kreditkartenrechnung', '-'], ['Migros Bank Kreditkarte Jahresbeitrag', 'fees.card'],
    ['Migros Bank Kreditrate Januar', 'loans.personal'], ['Migros Bank Privatkredit', 'loans.personal'], ['Migros Bank Kredit', 'loans.personal'],
    ['BVB AG', 'transport.bus-tram'], ['BVB ONLINE', 'transport.bus-tram'], ['BVB FANSHOP', '-'], ['ORCHESTRA AG', 'children.clothes'], ['ORCHESTRA STIFTUNG', '-'],
    ['LABORATORIUM CAFE', 'restaurants.coffee'], ['CAFE LABORATORIUM BERN', 'restaurants.coffee'], ['RESTAURANT LABORATORIUM', 'restaurants.restaurant'], ['LABOR BAR', 'restaurants.bar'], ['LABOR BAR ZUERICH', 'restaurants.bar'],
  ])('%s: %s', (text, expected) => {
    const found = recognise(text.replace('+', ''), text.startsWith('+') ? 90000 : -9000)
    expect(found ? found.category + (found.trust === 'ask' ? '?' : '') : '-').toBe(expected)
  })
})

describe('pay', () => {
  it.each(['Gutschrift Lohn Musterfirma AG', 'SALAIRE 11/2026 ENTREPRISE FICTIVE SARL', 'Musterfirma AG; Zahlungsgrund: Lohn November', 'Arbeit AG; 8000 Zuerich; Salaerzahlung; Zahlungsgrund: Dezember', 'Kantonsspital Aarau AG; Gutschrift; Mitteilung: Salär 11.2026', 'Migros Aare; Mitteilung: Lohn', 'Stipendio Ditta Fittizia SA', 'LOHN SPITAL', 'Gutschrift Lohn Lea Brunner', 'Stadt Zürich Lohn November'])(
    '%s', (text) => expect(sorted(text, 500000)).toBe('income.salary'))
  it.each(['Gutschrift Muster, Peter; Mitteilung: Lohn Babysitter', 'Gutschrift Peter Lohn', 'Landi Corsin, Lohn', 'TWINT von Anna Lohn', 'Gutschrift Corsin Lohn', 'Gutschrift Anna Keller Lohn Putzfrau', 'Käser, Corsin; +41790000000; Gutschrift UBS TWINT; Mitteilung: Lohn'])(
    '%s is only proposed', (text) => { expect(sorted(text, 9000)).toBeNull(); expect(proposed(text, 9000)).toBe('income.salary') })
  it('is nothing one pays', () => expect(sorted('Musterfirma AG; Zahlungsgrund: Lohn November', -500000)).toBeNull())
})

describe('the direction of the money', () => {
  it.each<[string, number, CategoryKey | null]>([
    ['ZALANDO SE GUTSCHRIFT', 5000, 'shopping.clothes'], ['HELSANA VERSICHERUNGEN AG', 5000, 'health-insurance'], ['HELSANA LEISTUNGSABRECHNUNG', 5000, 'income.insurance-refund'], ['HELSANA LEISTUNGSABRECHNUNG', -5000, 'health-insurance'],
    ['STEUERAMT AARAU RATE', -5000, 'taxes.cantonal'], ['STEUERAMT AARAU', 5000, 'taxes.cantonal'], ['STEUERAMT AARAU RUECKERSTATTUNG', 5000, 'income.tax-refund'],
    ['ARBEITSLOSENKASSE UNIA', 300000, 'income.benefits'], ['ARBEITSLOSENKASSE UNIA', -5000, null], ['PENSIONSKASSE BVG', 200000, 'income.pension'], ['PENSIONSKASSE BVG', -200000, null], ['MIETZINS WOHNUNG 3', 90000, null], ['SWISSQUOTE BANK SA', 90000, 'invested'],
    ['Swiss Life Rente', 200000, 'income.pension'], ['Gutschrift Helsana Leistungsabrechnung', 5000, 'income.insurance-refund'], ['HELSANA RUECKZAHLUNG', 5000, 'income.insurance-refund'], ['STEUERAMT AARAU ERSTATTUNG', 5000, 'income.tax-refund'], ['ASSURA REMBOURSEMENT', 5000, 'income.insurance-refund'],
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

describe('money of one\'s own', () => {
  const both = (text: string) => [isShopPayment(text, 5000), isShopPayment(text, -5000)]
  it.each([
    'EINZAHLUNG POST CH AG AARAU', 'EINZAHLUNG POSTSTELLE 5000 AARAU', 'BAREINZAHLUNG DIE POST AARAU', 'EINZAHLUNG AM SCHALTER DIE POST', 'VERSEMENT LA POSTE SUISSE', 'VERSEMENT AU GUICHET POST CH AG', 'VERSAMENTO LA POSTA SVIZZERA', 'VERSAMENTO CONTANTI POST CH AG', 'DEPOSIT POST CH AG', 'BAREINZAHLUNG COOP AARAU',
  ])('%s is money paid in', (text) => expect(isShopPayment(text, 50000)).toBe(false))
  it.each(['BALOISE BANK AG LEA BRUNNER', 'BALOISE BANK SOBA', 'MIGROS BANK AG', 'COOP BANK', 'BANQUE COOP', 'BANCA MIGROS', 'BANK BALOISE', 'ALLIANZ BANK', 'MIGROS FONDS', 'COOP PENSIONSKASSE', 'COOP SUPERCARD VISA', 'MIGROS CUMULUS KREDITKARTE'])(
    'the bank or fund %s is not the shop', (name) => { for (const text of [name, `GUTSCHRIFT ${name}`, `E-Banking Auftrag an ${name}`]) expect([text, ...both(text)]).toEqual([text, false, false]) })
  it('goes into the third pillar at any insurer', () => {
    const insurers = [...new Set(CATALOGUE.filter((e) => ['other-insurance', 'other-insurance.life'].includes(e.category) && e.name && e.trust === 'sure').map((e) => e.words[0]!.replaceAll('*', '')))]
    const texts = insurers.flatMap((name) => ['SAEULE 3A', 'VORSORGE', '3A', 'PILIER 3A', '3E PILIER', 'PILASTRO 3A', 'PREVOYANCE 3A'].map((words) => `${name} ${words}`))
    expect(insurers.length).toBeGreaterThan(8)
    expect(texts.filter((text) => both(text).includes(true))).toEqual([])
  })
})

describe('a bakery', () => {
  it.each(['Cashback Gutschrift', 'CASHBACK', 'Playback Records', 'Feedback GmbH', 'Outback Tours', 'Payback Punkte', 'Paperback Laden'])('%s is none', (text) => {
    for (const amount of [1000, -1000]) expect(recognise(text, amount)?.category).not.toBe('groceries.bakery')
  })
  it.each(['Dorfbäck Seon', 'DORFBAECK SEON', 'Quartierbäck'])('%s is one', (text) => expect(recognise(text, -1000)?.category).toBe('groceries.bakery'))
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
  const choose = (keys: string[], shopCategory: CategoryKey) => chooseCategory({ merchantId: 'm', amount: -500, shopCategory }, [], new Map(keys.map((k) => [k, k]))).categoryId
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
    expect(all.filter(({ pattern }) => !/^\*?[A-Z0-9]+([ .][A-Z0-9]+)*( \+ [A-Z0-9]+( [A-Z0-9]+)*)?[*#]?$/.test(pattern)).map((t) => t.pattern)).toEqual([])
  })
  it('gives every pattern to its own line', () => {
    const lost = all.filter(({ entry, pattern }) => {
      const found = recognise(pattern.replace(' + ', ' 1234 ').replaceAll('*', '').replace('#', '* A-5X1'), entry.category.startsWith('income') ? 1000 : -1000)
      return found?.category !== entry.category || found.name !== entry.name
    })
    expect(lost.map((t) => `${t.pattern}: ${t.entry.category}`)).toEqual([])
  })
})

describe('invented bookings', () => {
  const folder = new URL('./booking-texts/', import.meta.url)
  const texts = readdirSync(folder).flatMap((file) => readFileSync(new URL(file, folder), 'utf8').trim().split('\n').map((line) => line.split('\t') as [text: string, expected: string, sign: '+' | '-']))
  const result = texts.map(([text, expected, sign]) => ({ text, expected, got: sorted(text, sign === '+' ? 1000 : -1000) }))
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
  /** The best of three, and a limit far above what it takes: a busy computer is no reason to fail, one more loop over the catalogue is. */
  const best = (work: () => void) => Math.min(...[1, 2, 3].map(() => {
    const started = performance.now()
    work()
    return performance.now() - started
  }))
  it('reads 10 000 texts in a moment', () => {
    const texts = CATALOGUE.slice(0, 1000).map((e, i) => `Kauf/Dienstleistung vom 03.11.2026 Karte Nr. XXXX ${i} ${e.words[0]} ZUERICH ${i}`)
    recognise('WARM', -1)
    expect(best(() => { for (let i = 0; i < 10; i++) for (const text of texts) recognise(text, -100) })).toBeLessThan(1500)
  })
  it('gives nothing for nothing, and does not stumble over nonsense', () => {
    expect(['', ' ', ';;;', '*', '---', 'A'.repeat(300), 'A '.repeat(150)].map((t) => recognise(t, -100))).toEqual(Array(7).fill(null))
    expect(best(() => { for (const text of ['COOP '.repeat(5000), 'SBB + '.repeat(3000), 'BÄ'.repeat(9000)]) recognise(text, -100) })).toBeLessThan(250)
  })
})

describe('bills of a credit card', () => {
  const kindOf = (text: string) => {
    return cardPayment({ text, amount: -9000, onCard: false })
  }

  it.each([
    'Viseca Payment Services SA', 'VISECA CARD SERVICES SA RECHNUNG 10.2026', 'VISECA PAYMENT SERVICES SA HAGENHOLZSTRASSE 56 8050 ZUERICH', 'SWISSCARD AECS GMBH LSV KREDITKARTE', 'eBill Swisscard AECS GmbH Kartenabrechnung',
    'LSV+ Cembra Money Bank AG', 'Cembra Money Bank AG', 'CEMBRA MONEY BANK Kartenrechnung', 'CEMBRA CERTO! MASTERCARD PAIEMENT FACTURE', 'E-Banking Auftrag an Cembra Kreditkarte Certo Abrechnung', 'eBill Cornèrcard Monatsrechnung',
    'Zahlung an Kreditkarte Viseca Card Services', 'Pagamento fattura carta di credito Viseca', 'Paiement par LSV Viseca', 'Ordre permanent à Swisscard AECS GmbH', 'Belastung eBill 12.11.2026 UBS Kreditkarte', 'Dauerauftrag UBS Switzerland AG Kreditkarte 1234',
    'Lastschrift Zürcher Kantonalbank Kreditkarte', 'Rechnung Raiffeisenbank Kreditkarte', 'Rechnung November UBS Kreditkarte', 'UBS Kreditkarte Rechnung November 2026', 'UBS Kreditkarte, 8098 Zürich', 'PostFinance Kreditkarte 9000 St. Gallen',
    'Topcard Service AG', 'LSV TopCard Service AG 8152 Glattbrugg', 'BonusCard.ch AG 8021 Zürich', 'eBill Bonus Card', 'Migros Bank Cumulus Kreditkarte', 'LSV Migros Cumulus Kreditkarte',
    // Cards whose names sound like a shop.
    'Swisscard AECS American Express', 'LSV Swisscard AECS GmbH American Express', 'eBill Swisscard American Express Rechnung', 'Swisscard AECS GmbH Cashback Cards', 'Zahlung an Swisscard Cashback', 'Swisscard AECS Cashback American Express',
    'Cembra Ikea Kreditkarte', 'Cembra Fnac Mastercard', 'Cembra Conforama Card', 'Cembra TCS Mastercard', 'Swisscard Coop Supercard', 'Swisscard Miles & More Kreditkarte', 'Cembra Cumulus Mastercard',
    // Other ways to write the payment and the address.
    'Einzahlung Swisscard AECS GmbH', 'Einzahlung UBS Kreditkarte', 'Monatliche Zahlung Viseca', 'Addebito diretto Viseca', 'Zahlung Empfänger Viseca Payment Services SA', 'Begünstigter: Swisscard AECS GmbH',
    'CH93 0076 2011 6238 5295 7 Viseca Payment Services SA', 'CH9300762011623852957 UBS Kreditkarte', 'UBS Switzerland AG, Kreditkarten, Postfach, 8098 Zürich', 'Swisscard AECS GmbH Kreditkarte Postfach 227 8810 Horgen',
    'Viseca Payment Services SA Gebühren 0.00', 'Auftrag an Viseca Payment Services SA, Kosten 0.00', 'UBS Kreditkarte Gebühren CHF 0.00',
    // Whoever only does cards is paid for the card, whatever else the bank writes behind the name.
    'Zahlung Viseca Kreditkarte Sonnenhof Seon', 'Zahlung Viseca Kreditkarte Ikea', 'Zahlung Swisscard Mastercard Coop', 'Zahlung Viseca Ikea', 'Cembra Ikea Kreditkarte Sonnenhof Seon', 'E-Banking Auftrag an one Viseca Payment Services SA',
    'Swisscard AECS GmbH, Vertrag 12345678', 'Viseca Payment Services SA; Spesen 0.30', 'Viseca Payment Services SA, Gebühren CHF 1.50', 'TopCard Services AG, 8152 Glattbrugg', 'UBS Switzerland AG, c/o UBS Card Center',
    'Viseca Payment Services SA, 8050 Zürich, Ihre Rechnung vom 12. Dezember 2026, Kundennummer 123456', 'Cembra Money Bank AG, Bändliweg 20, Postfach, 8048 Zürich, Ihre Rechnung vom 12.12.2026',
    // The address of a bank is no shop either.
    'UBS Switzerland AG, Kreditkarten, Bahnhofstrasse 45, 8001 Zürich', 'PostFinance Kreditkarte, Mingerstrasse 20, 3030 Bern', 'Banque Migros Carte de crédit', 'BCV Carte de crédit, Rue du Lac 12, 1003 Lausanne', 'Raiffeisen Kreditkarte, Raiffeisenplatz 4, Postfach 1200, 9001 St. Gallen',
    // Cembra in the words of the other languages, and what is printed on every bill.
    'Cembra Money Bank SA, Case postale 1234, 8048 Zurich', 'Cembra Money Bank SA, Casella postale, 8048 Zurigo', 'Cembra Money Bank Ltd, Zurich', 'Cembra Money Bank AG, Kundennummer 12345', 'Cembra Money Bank SA, facture carte',
    'Cembra Money Bank AG, Karte 1234', 'Cembra Money Bank AG, Bändliweg 20, 8048 Zürich, Kartenkonto',
    // The day it is due, and how it is collected.
    'Viseca Payment Services SA, échéance 24.12.2026', 'Viseca Payment Services SA, échéance le 24 décembre', 'Direct debit Viseca', 'Viseca Payment Services SA, direct debit', 'Viseca Payment Services SA, débit direct', 'Viseca Payment Services SA LSV-Debit',
    'BonusCard.ch AG, Visa Bonus Card, 8021 Zürich', 'BonusCard.ch, 8021 Zürich', 'BCV Carte de crédit, Avenue de la Gare 4, 1003 Lausanne', 'UBS Kreditkarte, Via Nassa 12, 6900 Lugano',
  ])('%s', (text) => expect(kindOf(text)).toBe('bill'))

  it.each([
    // Paid with the card, whoever got the money.
    'Sonnenhof Seon, Zahlung UBS Kreditkarte', 'SONNENHOF UBS KREDITKARTE 1234', 'Schreinerei Huber PostFinance Kreditkarte', 'Praxis Dr. Meier Zahlung mit PostFinance Kreditkarte', 'WERKHOF THALHEIM RAIFFEISEN KREDITKARTE 4521',
    'Sonnenhof Seon Viseca Kreditkarte', 'Werkhof Thalheim, Zahlung Swisscard Mastercard', 'PIZZA24 UBS Kreditkarte', 'Einkauf UBS Kreditkarte 1234', 'Zahlung mit UBS Kreditkarte', 'UBS Kreditkarte 1234 Sonnenhof Seon',
    'Achat carte Viseca 12.08.2026 CONFORAMA VILLENEUVE', 'Sonnenhof Seon; UBS Kreditkarte; Zahlung',
    'Ikea Spreitenbach Zahlung Cembra Mastercard', 'Kauf Swisscard American Express Ikea',
    // A pass for skiing, and a card of a shop.
    'TopCard 7270 Davos', 'TopCard AG 7050 Arosa', 'TOPCARD', 'Einkauf TopCard 7270 Davos Platz', 'Bonus Card 5000 Aarau', 'Fitness Bonus Card', 'Kiosk Bonuscard',
    // The same banks give loans.
    'Cembra Money Bank Kredit', 'E-Banking Auftrag an Cembra Kredit', 'Cembra Money Bank Kreditvertrag 1234', 'CEMBRA MONEY BANK AG RATE', 'Cembra Money Bank Ratenzahlung', 'Cembra Money Bank crédit', 'Cembra Money Bank prêt personnel',
    'Cembra Money Bank mensualité', 'Cembra Money Bank prestito', 'Cembra Money Bank rata 12', 'Cembra Money Bank Autoleasing', 'LSV Cembra Money Bank AG Leasingrate', 'Cembra Money Bank; 8048 Zürich; Kreditrate',
    // And they take fees.
    'VISECA KREDITKARTE JAHRESBEITRAG', 'Viseca Jahresbeitrag', 'Swisscard Jahresgebühr', 'Viseca One Gebühr', 'Mahngebühr Swisscard', 'Cornèrcard cotisation annuelle', 'Swisscard Mahnspesen', 'Viseca Gebühren 20.00',
    'Cembra Money Bank Finanzierung', 'Cembra Abzahlung', 'Cembra Money Bank Vertrag 12345', 'Cembra Ikea Kreditkarte Rate 3',
    // Cembra with something else: somebody has to look.
    'Cembra Money Bank AG, Möbel Pfister', 'CEMBRA MONEY BANK AG RESTAURANT KRONE', 'Cembra Money Bank AG, Sonnenhof Seon',
    'UBS Kreditkarte Sonnenhof, Bahnhofstrasse 4, 5000 Aarau', 'Migros Bank Kreditkarte Coop Aarau', 'Viseca Payment Services SA Gebühren 20.00',
    // Bought in instalments: the shop has a card with them, and this is a loan all the same.
    'Cembra Money Bank AG IKEA Ratenkauf', 'Cembra Ratenkauf Fnac', 'Cembra Money Bank AG Conforama financement', 'Cembra Money Bank AG, Möbelfinanzierung Conforama', 'Cembra Money Bank AG Conforama Finanzkauf',
    'Cembra Money Bank AG Teilzahlungsvertrag Fnac', 'Cembra Money Bank AG IKEA Abzahlungsvertrag', 'Cembra Money Bank AG Fnac paiement échelonné', 'Cembra Money Bank AG Conforama échéance 3/12', 'Cembra Money Bank AG Conforama acompte',
    'Cembra Money Bank AG IKEA installment 3 of 12', 'Cembra Money Bank AG Conforama finanziamento', 'Cembra Money Bank AG Conforama pagamento rateale', 'Cembra Money Bank AG Autofinanzierung TCS', 'Cembra IKEA financing',
    // Fees and interest in every language.
    'Viseca interest', 'Viseca intérêts', 'Viseca interessi', 'Viseca annual fee', 'Viseca annual fees', 'Cornèrcard quota annuale', 'Cornèrcard canone annuo', 'Swisscard cotisation annuelle',
    // A debit card of theirs is money that is gone.
    'Belastung Viseca Debit Mastercard Migros Aarau', 'Belastung Cornercard Visa Debit Denner Seon', 'Zahlung Viseca Visa Debit SBB', 'Zahlung Viseca Debitkarte Coop', 'Paiement Viseca carte de débit Manor', 'Pagamento Cornèrcard carta di debito Coop',
    // A shop in a street, and one with a bonus card.
    'UBS Kreditkarte Rue du Lac Coiffeur 12', 'PostFinance Kreditkarte Place du Marché Boulangerie Dupont 12', 'UBS Kreditkarte Via Nassa Boutique Rossi 12', 'BCV Carte de crédit Rue du Lac Café 4', 'UBS Kreditkarte Rue du Lac Denner 12',
    'Bonuscard CH Fitness', 'Bonus Card CH Kiosk Aarau',
  ])('%s is none', (text) => expect(kindOf(text)).toBeNull())

  // What is printed on the bill: who sends it, which card it is, the address, and how the bank writes it.
  const ISSUERS: [names: string[], products: string[], addresses: string[]][] = [
    [['Swisscard AECS GmbH', 'SWISSCARD AECS GMBH'],
      ['Cashback', 'Cashback Cards', 'Cashback American Express', 'Cashback Amex', 'American Express', 'SWISS Miles & More', 'Miles & More Classic', 'Supercard', 'Poinz', 'Credit Suisse', 'Bonviva', 'Visa', 'Mastercard', 'KKG', 'Coop Supercard', 'Vertrag 12345678'],
      ['Neugasse 18, 8810 Horgen', 'Postfach 227, 8810 Horgen', '8810 Horgen', 'Horgen']],
    [['Viseca Payment Services SA', 'Viseca Card Services SA'],
      ['one', 'Visa Classic', 'Mastercard Gold', 'Manor World Mastercard', 'Flex', 'Kantonalbank Visa', 'Raiffeisen Visa', 'Migros Bank Visa', 'Bank Cler', 'Valiant'],
      ['Hagenholzstrasse 56, 8050 Zürich', 'Postfach 7007, 8050 Zürich', '8050 Zürich', 'Zürich', 'Zuerich']],
    [['Cembra Money Bank AG'],
      ['Certo', 'Certo! One', 'Cumulus-Mastercard', 'Migros Cumulus', 'TCS Mastercard', 'TCS Card', 'Ikea Family Kreditkarte', 'Ikea', 'Fnac', 'Conforama', 'Lipo', 'SPAR Friends', 'LIPO Friends Mastercard', 'MoneyCard', 'GoldCard', 'PremiumCard', 'Mastercard Certo'],
      ['Bändliweg 20, 8048 Zürich', '8048 Zürich', 'Zürich']],
    [['Cornèr Bank AG Cornercard', 'Cornèrcard'], ['Visa', 'Mastercard', 'Miles & More', 'Reka'], ['Via Canova 16, 6900 Lugano', '6901 Lugano', 'Lugano']],
    [['BonusCard.ch AG'], ['Visa Bonus Card', 'LibertyCard', 'Simply'], ['Postfach, 8021 Zürich', 'Hohlstrasse 535, 8048 Zürich', 'Zürich']],
    [['TopCard Service AG'], ['UBS Visa'], ['Flughofstrasse 35, 8152 Glattbrugg', 'Glattbrugg']],
    [['UBS Card Center AG'], ['UBS Visa Classic'], ['Flughofstrasse 35, 8152 Glattbrugg', 'Glattbrugg']],
  ]
  it('are bills with every card, address and layout', () => {
    const texts = ISSUERS.flatMap(([names, products, addresses]) => names.flatMap((name) => ['', ...products].flatMap((product) => ['', ...addresses].flatMap((address) =>
      [' ', ', ', '; '].flatMap((sign) => ['', 'E-Banking Auftrag ', 'LSV ', 'Belastung eBill ', 'Zahlung '].map((way) => way + [name, product, address].filter(Boolean).join(sign)))))))
    expect(texts.length).toBeGreaterThan(6000)
    expect(texts.filter((text) => kindOf(text) !== 'bill')).toEqual([])
  })
  it('are not what was paid with a debit card: that goes to the shop', () => {
    expect(['Belastung Viseca Debit Mastercard Migros Aarau', 'Belastung Cornercard Visa Debit Denner Seon', 'Zahlung Viseca Visa Debit SBB'].map((text) => sorted(text, -9000))).toEqual(['groceries.supermarket', 'groceries.supermarket', 'transport.train'])
  })
  it('never go to the shop whose name stands behind a lender', () => {
    const texts = ['Cembra Money Bank AG, Möbel Pfister', 'CEMBRA MONEY BANK AG RESTAURANT KRONE', 'LSV Cembra Money Bank AG, Conforama', 'Cembra Fnac Rate 3']
    expect(texts.filter((text) => sorted(text, -9000))).toEqual([])
    expect(sorted('LSV Cembra Money Bank AG Leasingrate', -9000)).toBe('loans.leasing')
  })
  it('a fee as large as the row is the fee itself', () => {
    expect(cardPayment({ text: 'Viseca Payment Services SA Gebühren 2.00', amount: -200, onCard: false })).toBeNull()
  })
})
