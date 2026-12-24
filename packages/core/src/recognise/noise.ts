/** Bank words in front of the name that say how it was paid, not to whom. */
const LEAD_INS = [
  /^(KAUF|EINKAUF|ZAHLUNG|ONLINE-?SHOPPING|ONLINE-?EINKAUF|WARENBEZUG|BEZUG)( UND DIENSTLEISTUNG(EN)?)?( MIT)?( (VISA|DEBIT|MASTERCARD|MAESTRO))*( DEBIT)?( KARTE)?( VOM| NR\.?)?\b/,
  /^(DEBITKARTE|KARTENZAHLUNG|CARD PAYMENT|PURCHASE|E-?BANKING(-?AUFTRAG)?|DAUERAUFTRAG|LSV|EBILL|GUTSCHRIFT|LASTSCHRIFT|BELASTUNG|LOHN(ZAHLUNG)?|SAL[AÄ]E?R|GEHALT|UEBERTRAG|ÜBERTRAG)\b/,
  /^(TWINT)( (GELD (GESENDET|EMPFANGEN)|ZAHLUNG|BELASTUNG|GUTSCHRIFT))?\b/,
  /^(AN|VON|TO|FROM|FÜR|ZU GUNSTEN)\b/,
  /^(SUMUP|PAYPAL|SQ|ZETTLE|WL|PP|SP) ?\*/,
]

/** No bank writes more. Everything after it is ignored when looking for the shop. */
export const LONGEST = 300

export function stripNoise(raw: string): string {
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

/**
 * In "Shop; street; card; transaction number" only the first part is a name. Taking all of it would make a new shop out of
 * every row. Parts that only say how it was paid are skipped.
 */
export function namePart(raw: string): string {
  if (!raw.includes(';')) return raw
  const parts = raw.slice(0, LONGEST).split(';')
  return parts.find((part) => /\p{L}{2}/u.test(stripNoise(part))) ?? raw
}
