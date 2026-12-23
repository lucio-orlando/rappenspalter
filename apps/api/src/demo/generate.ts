import {
  daysInMonth, type Month, monthOf, monthsUpTo, type ParsedRow, type PlainDate, seededRandom, shiftMonth, sum, weekday,
} from '@rappen/core'

/** Lea and Marco are invented, and so is every booking below. */
export type DemoAccount = 'joint' | 'lea' | 'visa' | 'marco'
export interface DemoRow extends ParsedRow {
  account: DemoAccount
}

export const DEMO_MONTHS = 14
const SEED = 20260

type Shop = [account: DemoAccount, text: string, weight: number]

const GROCERIES: Shop[] = [
  ['joint', 'MIGROS M AARAU 4412', 9], ['joint', 'COOP-2231 AARAU', 6], ['joint', 'MIGROS M LENZBURG 4460', 3], ['joint', 'DENNER AARAU 811', 3],
  ['joint', 'VOLG KUETTIGEN 118', 2], ['marco', 'COOP PRONTO AARAU 7731', 1],
]
const RESTAURANTS: Shop[] = [
  ['joint', 'JUST EAT.CH AMSTERDAM', 5], ['visa', 'TIBITS AARAU', 3], ['joint', 'PIZZERIA DA ENZO AARAU', 3], ['visa', 'RESTAURANT KRONE LENZBURG', 2],
  ['marco', 'MIGROS TAKE AWAY AARAU 4413', 4],
]
const SHOPPING: Shop[] = [['visa', 'DIGITEC GALAXUS AG ZUERICH', 3], ['visa', 'ZALANDO SE BERLIN', 3], ['marco', 'MANOR AG AARAU', 2], ['marco', 'H & M AARAU 0442', 2]]
const LEISURE: Shop[] = [['visa', 'KITAG KINO AARAU', 3], ['marco', 'EX LIBRIS AG DIETIKON', 2]]
const TRANSPORT: Shop[] = [['visa', 'SBB MOBILE BERN', 5], ['marco', 'MIGROL TANKSTELLE BUCHS', 2]]
const HOUSEHOLD: Shop[] = [['joint', 'JUMBO AARAU 3301', 2], ['joint', 'COOP BAU+HOBBY SUHR', 2], ['joint', 'IKEA AG SPREITENBACH', 1]]
const HEALTH: Shop[] = [['joint', 'AMAVITA APOTHEKE AARAU', 1]]

/** Francs per month, oldest first. The last column is the unfinished month in the sample files. */
const TARGETS = {
  groceries: [930, 905, 940, 985, 990, 975, 990, 985, 960, 720, 950, 940, 965, 880, 910],
  restaurants: [365, 390, 370, 335, 320, 340, 228, 235, 230, 300, 290, 310, 295, 270, 280],
  shopping: [350, 395, 640, 310, 365, 400, 385, 420, 340, 390, 365, 410, 238, 214, 260],
  leisure: [70, 82, 96, 75, 64, 88, 79, 71, 90, 60, 84, 76, 80, 92, 70],
  transport: [105, 120, 90, 98, 112, 126, 118, 104, 97, 140, 101, 119, 108, 85, 96],
  household: [130, 95, 118, 240, 88, 124, 142, 105, 96, 72, 133, 121, 98, 70, 110],
  health: [38, 0, 52, 44, 61, 0, 35, 48, 0, 29, 0, 42, 57, 0, 24],
}

const xx = (n: number) => String(n).padStart(2, '0')

/** All rows of the demo, from 14 months back to the 20th of the month after `lastMonth`. */
export function generateDemo(lastMonth: Month): DemoRow[] {
  const months = monthsUpTo(shiftMonth(lastMonth, 1), DEMO_MONTHS + 1)
  const rows: (DemoRow & { order: number })[] = []
  let order = 0
  const cardByMonth = new Map<Month, number>()

  months.forEach((month, index) => {
    const random = seededRandom(SEED + index * 101)
    const year = Number(month.slice(0, 4))
    const calendarMonth = Number(month.slice(5))
    const length = daysInMonth(year, calendarMonth)
    const date = (day: number): PlainDate => `${month}-${xx(Math.min(day, length))}`
    const put = (account: DemoAccount, day: number, francs: number, text: string) => {
      rows.push({ account, date: date(day), amount: Math.round(francs * 100), currency: 'CHF', text, bankRef: null, order: order++ })
    }

    /** Exactly `target` francs, spread over believable visits and rounded to five Rappen. */
    const spend = (target: number, average: number, shops: Shop[], days: (day: number) => boolean = () => true) => {
      if (target <= 0) return
      const visits = Math.max(1, Math.round(target / average))
      const weights = Array.from({ length: visits }, () => 0.45 + random() * 1.1)
      const total = weights.reduce((a, b) => a + b, 0)
      let left = target * 100
      const allDays = Array.from({ length }, (_, i) => i + 1).filter(days)
      weights.forEach((weight, i) => {
        const amount = i === visits - 1 ? left : Math.round((target * 100 * weight) / total / 5) * 5
        left -= amount
        let pick = random() * sum(shops.map((s) => s[2]))
        const shop = shops.find((s) => (pick -= s[2]) < 0) ?? shops[0]!
        put(shop[0], allDays[Math.floor(((i + random()) / visits) * allDays.length)]!, -amount / 100, shop[1])
      })
    }

    // Income and what both put into the household account
    // Marco's 13th salary comes in two halves. December's goes straight into the final tax bill.
    const extra = calendarMonth === 12 || calendarMonth === 6 ? 2560 : 0
    put('lea', 25, 3860, 'LOHN KANTONSSPITAL AARAU AG')
    put('marco', 25, 5120 + extra, 'SALAER HOLZBAU WEBER AG')
    put('lea', 26, -2500, 'DAUERAUFTRAG HAUSHALTSKONTO LEA UND MARCO')
    put('joint', 26, 2500, 'GUTSCHRIFT VON LEA BRUNNER')
    put('marco', 26, -3800, 'DAUERAUFTRAG HAUSHALTSKONTO LEA UND MARCO')
    put('joint', 27, 3800, 'GUTSCHRIFT VON MARCO KELLER')

    // The same every month
    put('joint', 1, -2580, 'LIVIA IMMOBILIEN AG MIETE')
    put('joint', 2, -742.3, 'CSS KRANKENVERSICHERUNG AG LUZERN')
    put('joint', 5, -64, 'INIT7 SCHWEIZ AG WINTERTHUR')
    put('joint', 8, -69.9, 'SWISSCOM (SCHWEIZ) AG BERN')
    put('joint', 15, -1380, 'STEUERAMT AARAU RATE')
    if (calendarMonth === 12) put('joint', 19, -1940, 'STEUERAMT AARAU SCHLUSSRECHNUNG')
    put('marco', 3, -83, 'A-WELLE ABO AARAU')
    put('marco', 4, -79, 'KRAFTWERK GYM AARAU')
    put('visa', 12, index >= 10 ? -20.9 : -18.9, 'NETFLIX.COM 866-579-7172')
    put('visa', 18, -21.95, 'SPOTIFY P1A2B3C4 STOCKHOLM')
    put('visa', 21, -12.9, 'HEADSPACE INC SANTA MONICA')
    if (index <= 11) put('visa', 14, -12.9, 'DISNEY PLUS AMSTERDAM')

    // Now and then
    if ([2, 5, 8, 11, 14].includes(index)) put('joint', 16, -[186.4, 231.75, 204.1, 168.55, 194.3][(index - 2) / 3]!, 'ENIWA AG STROMRECHNUNG')
    if (index === 5 || index === 11) put('joint', 30, -1160, 'EIDG. STEUERVERWALTUNG BERN')
    if (index === 0 || index === 12) put('joint', 11, -486.2, 'SCHWEIZERISCHE MOBILIAR HAUSRAT')
    if (index === 0 || index === 12) put('joint', 14, -335, 'SERAFE AG RADIO UND TV')

    // Everyday life
    const t = (key: keyof typeof TARGETS) => TARGETS[key][index]!
    spend(t('groceries'), 52, GROCERIES)
    spend(t('restaurants'), 41, RESTAURANTS)
    for (const day of [6, 13, 19, 27]) put('visa', day + Math.floor(random() * 2), -(10.4 + Math.floor(random() * 8) / 5), 'STARBUCKS COFFEE BHF AARAU')
    spend(t('shopping'), 78, SHOPPING)
    spend(t('leisure'), 34, LEISURE)
    spend(t('transport'), 21, TRANSPORT)
    spend(t('household'), 55, HOUSEHOLD)
    spend(t('health'), 28, HEALTH, (day) => weekday(date(day)) < 5)

    // A week in the mountains
    if (index === 8) put('visa', 6, -1180, 'BOOKING.COM AMSTERDAM')
    if (index === 9) {
      put('visa', 14, -214, 'SBB MOBILE BERN')
      put('visa', 17, -168.4, 'BERGHAUS ALPSTEIN WASSERAUEN')
    }
    if (index === 11) put('joint', 9, -385, 'ZAHNARZTPRAXIS DR. FREI AARAU')
    if (index === 13) {
      put('visa', 7, -98, 'TICKETCORNER AG RUEMLANG')
      put('visa', 16, 89.9, 'ZALANDO SE BERLIN GUTSCHRIFT')
      put('joint', 21, -118.6, 'COOP CITY AARAU 0091')
      // Charged twice, and nobody has noticed yet
      put('joint', 10, -42.6, 'AMAVITA APOTHEKE AARAU')
      put('joint', 11, -42.6, 'AMAVITA APOTHEKE AARAU')
    }
    if (index === 8) {
      put('lea', 12, -180, 'E-BANKING-AUFTRAG AN MARCO KELLER')
      put('marco', 13, 180, 'GUTSCHRIFT VON LEA BRUNNER')
    }
    if (index === 10 || index === 13) put('marco', 28, index === 10 ? -96.8 : -124.5, 'CEMBRA MONEY BANK AG KREDITKARTE')

    // Private things, marked as such by the seed
    if (index % 2 === 1) put('visa', 20, -95, 'COIFFEUR SALON MIA AARAU')
    put('marco', 17, -(14.9 + (index % 4) * 10), 'STEAMGAMES.COM HAMBURG')
    if (index === 13) {
      put('visa', 24, -240, 'UHREN BUCHER AARAU')
      put('marco', 22, -380, 'GOLDSCHMIEDE HUBER LENZBURG')
    }

    // Rows nobody could sort without asking
    if (index === 12) {
      put('joint', 24, -23.5, 'TWINT ZAHLUNG HOFLADEN SUTER MOERIKEN')
      put('marco', 30, -45, 'TWINT ZAHLUNG ANNA K.')
      put('visa', 28, -54.8, 'BUCHHANDLUNG KRONENGASSE AARAU')
    }
    if (index === 13) {
      put('joint', 7, -31, 'TWINT ZAHLUNG HOFLADEN SUTER MOERIKEN')
      put('joint', 21, -18.4, 'TWINT ZAHLUNG HOFLADEN SUTER MOERIKEN')
      put('marco', 5, -4.8, 'KAFI FREIRAUM AARAU 99812')
      put('marco', 5, -4.8, 'KAFI FREIRAUM AARAU 99812')
      put('marco', 14, -89, 'VELO ZENTRUM AARAU')
      put('marco', 19, -30, 'TWINT ZAHLUNG ANNA K.')
      put('visa', 9, -39.9, 'PAYPAL *ETSYSTUDIO')
      put('visa', 11, -86, 'ATELIER NORD GMBH ZUERICH')
      put('joint', 14, -6, 'PARKHAUS KASINO AARAU 3312')
      put('joint', 28, -8, 'PARKHAUS KASINO AARAU 3312')
      put('joint', 22, -14.5, 'SUMUP *MARKTSTAND BIO 22.11.')
      put('joint', 18, -62, 'WERKHOF THALHEIM')
      // One transfer with two possible partners
      put('marco', 11, -200, 'UEBERTRAG HAUSHALTSKONTO FERIEN')
      put('joint', 11, 200, 'GUTSCHRIFT FERIENKASSE')
      put('joint', 13, 200, 'GUTSCHRIFT FERIENKASSE')
    }
    if (index === 14) {
      put('joint', 6, -27.4, 'TWINT ZAHLUNG HOFLADEN SUTER MOERIKEN')
      put('marco', 9, -4.8, 'KAFI FREIRAUM AARAU 99812')
      put('marco', 9, -4.8, 'KAFI FREIRAUM AARAU 99812')
      put('visa', 8, -64.5, 'SPIELWAREN ZAUBERLADEN AARAU')
    }

    // The card is paid at the end of the following month
    cardByMonth.set(month, sum(rows.filter((r) => r.account === 'visa' && monthOf(r.date) === month).map((r) => r.amount)))
    const bill = index === 0 ? 41235 : -cardByMonth.get(shiftMonth(month, -1))!
    put('lea', 27, -bill / 100, 'VISECA PAYMENT SERVICES SA')
    put('visa', 28, bill / 100, 'IHRE ZAHLUNG BESTEN DANK')
  })

  // Bank references count up within one day, so a longer export gives the same row the same number.
  rows.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order)
  const perDay = new Map<string, number>()
  return rows.map(({ order: _, ...row }) => {
    if (row.account !== 'joint' && row.account !== 'marco') return row
    const day = `${row.account}${row.date}`
    const n = (perDay.get(day) ?? 0) + 1
    perDay.set(day, n)
    return { ...row, bankRef: `${row.account === 'joint' ? 'HH' : 'MK'}${row.date.replaceAll('-', '')}${xx(n)}` }
  })
}
