/**
 * Frozen on 23 December 2026. Never change anything in this file, not even a mistake.
 *
 * Every row in every database carries a key that was made here, and a booking is recognised by it when a file overlaps
 * with an older one. Any other result brings those rows a second time. So this is a copy of how names were cleaned then,
 * with its own words, places and shops. What people see is made in merchant.ts and in the catalogue: change those.
 */

const PLACES =
  'AARAU|ZURICH|ZUERICH|ZÜRICH|BERN|BASEL|LENZBURG|LUZERN|WINTERTHUR|BADEN|BRUGG|OLTEN|ZUG|GENEVE|LAUSANNE|CHUR|ST\\.? GALLEN|THUN|BIEL|SUHR|BUCHS|MOERIKEN|WASSERAUEN|KUETTIGEN|HAMBURG|BERLIN|SCHWEIZ|SWITZERLAND|CHE|CH'

const TOWN_AT_THE_END = new RegExp(`[ ,]+(?:${PLACES})$`)

/** Bank words in front of the name that say how it was paid, not to whom. */
const LEAD_INS = [
  /^(KAUF|EINKAUF|ZAHLUNG|ONLINE-?SHOPPING|ONLINE-?EINKAUF|WARENBEZUG|BEZUG)( UND DIENSTLEISTUNG(EN)?)?( MIT)?( (VISA|DEBIT|MASTERCARD|MAESTRO))*( DEBIT)?( KARTE)?( VOM| NR\.?)?\b/,
  /^(DEBITKARTE|KARTENZAHLUNG|CARD PAYMENT|PURCHASE|E-?BANKING(-?AUFTRAG)?|DAUERAUFTRAG|LSV|EBILL|GUTSCHRIFT|LASTSCHRIFT|BELASTUNG|LOHN(ZAHLUNG)?|SAL[AÄ]E?R|GEHALT|UEBERTRAG|ÜBERTRAG)\b/,
  /^(TWINT)( (GELD (GESENDET|EMPFANGEN)|ZAHLUNG|BELASTUNG|GUTSCHRIFT))?\b/,
  /^(AN|VON|TO|FROM|FÜR|ZU GUNSTEN)\b/,
  /^(SUMUP|PAYPAL|SQ|ZETTLE|WL|PP|SP) ?\*/,
]

/** No bank writes more. Everything after it is ignored when looking for the shop. */
const LONGEST = 300

function stripNoise(raw: string): string {
  let text = raw
    .slice(0, LONGEST)
    .toUpperCase()
    .replace(/\s+/g, ' ')
    // Card numbers, whole or masked: 4444 5555 6666 7777, XXXX XXXX XXXX 1234, 5123**1234
    .replace(/\b(?:\d{4}[ -]?){3}\d{4}\b/g, ' ')
    // At most 40 characters each, so that no text can make the search run for long.
    .replace(/[X*•]{2}[X*• -]{0,40}\d{2,4}\b/g, ' ')
    .replace(/\b\d{4,6}[X*•]{2,12}\d{2,4}\b/g, ' ')
    .replace(/\b(KARTE|CARD|KARTEN)[- ]?(NR|NO|NUMMER)?\.?:? ?(?=\s|$)/g, ' ')
    // Dates and times
    .replace(/\b\d{1,2}\.\d{1,2}\.(\d{4}|\d{2})?\b/g, ' ')
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[:.]\d{2}( UHR)?\b/g, ' ')
    // Terminal and reference numbers
    .replace(/\b(TERMINAL|TERM|REF|REFERENZ|TID|TRX)[-.: ]*(NR\.? ?)?[A-Z]?\d+\b/g, ' ')
    .replace(/#\s?\d+/g, ' ')
    .replace(/\b[A-Z]?\d{3,}[A-Z]?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  for (let pass = 0; pass < 3; pass++) {
    for (const leadIn of LEAD_INS) text = text.replace(leadIn, '').trim()
    text = text.replace(/^[,;:.\-/ ]+|(?: \.|[,;:\-/ ])+$/g, '')
  }
  return text
}

/** Specific names first. No name: the text itself is the key. */
const SHOPS: readonly (readonly [match: RegExp, name: string])[] = [
  [/\bMIGROS (TAKE ?AWAY|RESTAURANT)\b|\bMIGROS-?RESTAURANT/, 'Migros Restaurant'],
  [/\bCOOP RESTAURANT\b/, 'Coop Restaurant'],
  [/\bCOOP PRONTO\b/, 'Coop Pronto'],
  [/\bCOOP CITY\b/, 'Coop City'],
  [/\bCOOP BAU|\bCOOP B\+H/, 'Coop Bau+Hobby'],
  [/\bMIGROL\b/, 'Migrol'],
  [/\bMIGROS ?BANK\b/, 'Migros Bank'],
  [/\bMIGROS\b|\bMMM?\b(?= )/, 'Migros'],
  [/\bCOOP\b/, 'Coop'],
  [/\bDENNER\b/, 'Denner'],
  [/\bALDI\b/, 'Aldi'],
  [/\bLIDL\b/, 'Lidl'],
  [/\bVOLG\b/, 'Volg'],
  [/\bALNATURA\b/, 'Alnatura'],
  [/\bUBER ?\*? ?EATS\b/, 'Uber Eats'],
  [/\bEAT\.CH\b|\bJUST ?EAT\b/, 'Just Eat'],
  [/\bMCDONALD'?S\b/, "McDonald's"],
  [/\bSTARBUCKS\b/, 'Starbucks'],
  [/\bTIBITS\b/, 'Tibits'],
  [/\bSPETTACOLO\b/, 'Caffè Spettacolo'],
  [/\bRESTAURANT\b|\bPIZZERIA\b|\bTRATTORIA\b|\bKEBAB\b|\bTAKE ?AWAY\b/, ''],
  [/\bIKEA\b/, 'Ikea'],
  [/\bJUMBO\b/, 'Jumbo'],
  [/\bDIGITEC\b|\bGALAXUS\b/, 'Digitec Galaxus'],
  [/\bZALANDO\b/, 'Zalando'],
  [/\bMANOR\b/, 'Manor'],
  [/\bH ?& ?M\b/, 'H&M'],
  [/\bSTEAM ?(GAMES|POWERED)/, 'Steam'],
  [/\bEX ?LIBRIS\b/, 'Ex Libris'],
  [/\bKITAG\b|\bPATH[EÉ]\b|\bKINO\b/, 'Kino'],
  [/\bTICKETCORNER\b/, 'Ticketcorner'],
  [/\bNETFLIX\b/, 'Netflix'],
  [/\bSPOTIFY\b/, 'Spotify'],
  [/\bDISNEY ?(PLUS|\+)/, 'Disney+'],
  [/\bAPPLE\.COM\/BILL\b|\bITUNES\b/, 'Apple'],
  [/\bHEADSPACE\b/, 'Headspace'],
  [/\bAUDIBLE\b/, 'Audible'],
  [/\bSWISSCOM\b/, 'Swisscom'],
  [/\bSUNRISE\b/, 'Sunrise'],
  [/\bSALT MOBILE\b/, 'Salt'],
  [/\bINIT7\b/, 'Init7'],
  [/\bCSS (KRANKEN|VERSICHERUNG)/, 'CSS'],
  [/\bHELSANA\b/, 'Helsana'],
  [/\bSWICA\b/, 'Swica'],
  [/\bSANITAS\b/, 'Sanitas'],
  [/\bMOBILIAR\b/, 'Die Mobiliar'],
  [/\bAXA\b/, 'AXA'],
  [/\bSERAFE\b/, 'Serafe'],
  [/\bEIDG\.? STEUER/, 'Federal tax'],
  [/\bSTEUER(AMT|VERWALTUNG|N)\b|\bGEMEINDESTEUER/, 'Tax office'],
  [/\bSBB (GA|HALBTAX|ABO)\b|\bSWISSPASS\b/, 'SBB travelcard'],
  [/\bSBB\b/, 'SBB'],
  [/\bMOBILITY (CARSHARING|GENOSSENSCHAFT)|\bPUBLIBIKE\b/, 'Mobility'],
  [/\bAPOTHEKE\b|\bPHARMACIE\b|\bAMAVITA\b/, 'Pharmacy'],
  [/\bEWZ\b|\bBKW\b|\bIB AARAU\b|\bEKZ\b|\bENIWA\b/, 'Electricity'],
  [/\bEASYJET\b/, 'easyJet'],
  [/\bBOOKING\.COM\b/, 'Booking.com'],
  [/\bSWISS INTL\b|\bSWISS AIR\b/, 'Swiss'],
  [/\bAIRBNB\b/, 'Airbnb'],
  [/\bSWISSQUOTE\b/, 'Swissquote'],
  [/\bINTERACTIVE BROKERS\b|\bIBKR\b/, 'Interactive Brokers'],
  [/\bDEGIRO\b/, 'Degiro'],
  [/\bTRUE ?WEALTH\b/, 'True Wealth'],
  [/\bSELMA FINANCE\b/, 'Selma'],
  [/\bVIAC\b/, 'VIAC'],
  [/\bFINPENSION\b/, 'finpension'],
  [/\bFRANKLY\b/, 'frankly'],
  [/\bETF\b|\bFONDSSPARPLAN\b|\bWERTSCHRIFTENKAUF\b/, ''],
]

const SMALL_WORDS = new Set(['UND', 'AND', 'DER', 'DIE', 'DAS', 'AM', 'IM', 'DE', 'LA', 'LE', 'DU', 'VON', 'OF', 'DA'])
const KEEP_UPPER = new Set(['AG', 'SA', 'SBB', 'ZKB', 'UBS', 'CSS', 'AXA', 'GMBH', 'IWB', 'VBZ'])

const titleCase = (text: string) =>
  text
    .split(' ')
    .map((word, index) => {
      if (KEEP_UPPER.has(word)) return word === 'GMBH' ? 'GmbH' : word
      if (index > 0 && SMALL_WORDS.has(word)) return word.toLowerCase()
      return word.toLowerCase().replace(/(^|[-'’(/&])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    })
    .join(' ')

const toKey = (name: string) => name.toUpperCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

function namePart(raw: string): string {
  if (!raw.includes(';')) return raw
  const parts = raw.slice(0, LONGEST).split(';')
  return parts.find((part) => /\p{L}{2}/u.test(stripNoise(part))) ?? raw
}

/** The shop as the app understood it then. */
export function bookingShopKey(rawText: string): string {
  const part = namePart(rawText)
  const stripped = stripNoise(part)
  const upper = part.slice(0, LONGEST).toUpperCase().replace(/\s+/g, ' ')
  const [, shop] = SHOPS.find(([match]) => match.test(stripped)) ?? SHOPS.find(([match]) => match.test(upper)) ?? []
  if (shop) return toKey(shop)

  let text = stripped
  for (let i = 0; i < 2; i++) {
    const shorter = text.replace(TOWN_AT_THE_END, '').trim()
    if (shorter.length >= 3) text = shorter
  }
  return toKey(titleCase(text) || 'Unknown') || 'UNKNOWN'
}
