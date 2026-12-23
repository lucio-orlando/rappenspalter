import type { CategoryKey } from './categories.js'

interface Shop {
  match: RegExp
  name: string
  /** Missing when the name alone does not say what the money was for. */
  category?: CategoryKey
}

/** Specific names first: "Migros Restaurant" must win over "Migros". */
export const SHOPS: readonly Shop[] = [
  { match: /\bMIGROS (TAKE ?AWAY|RESTAURANT)\b|\bMIGROS-?RESTAURANT/, name: 'Migros Restaurant', category: 'restaurants' },
  { match: /\bCOOP RESTAURANT\b/, name: 'Coop Restaurant', category: 'restaurants' },
  { match: /\bCOOP PRONTO\b/, name: 'Coop Pronto', category: 'groceries' },
  { match: /\bCOOP CITY\b/, name: 'Coop City', category: 'shopping' },
  { match: /\bCOOP BAU|\bCOOP B\+H/, name: 'Coop Bau+Hobby', category: 'household' },
  { match: /\bMIGROL\b/, name: 'Migrol', category: 'transport' },
  { match: /\bMIGROS ?BANK\b/, name: 'Migros Bank' },
  { match: /\bMIGROS\b|\bMMM?\b(?= )/, name: 'Migros', category: 'groceries' },
  { match: /\bCOOP\b/, name: 'Coop', category: 'groceries' },
  { match: /\bDENNER\b/, name: 'Denner', category: 'groceries' },
  { match: /\bALDI\b/, name: 'Aldi', category: 'groceries' },
  { match: /\bLIDL\b/, name: 'Lidl', category: 'groceries' },
  { match: /\bVOLG\b/, name: 'Volg', category: 'groceries' },
  { match: /\bALNATURA\b/, name: 'Alnatura', category: 'groceries' },
  { match: /\bUBER ?\*? ?EATS\b/, name: 'Uber Eats', category: 'restaurants' },
  { match: /\bEAT\.CH\b|\bJUST ?EAT\b/, name: 'Just Eat', category: 'restaurants' },
  { match: /\bMCDONALD'?S\b/, name: "McDonald's", category: 'restaurants' },
  { match: /\bSTARBUCKS\b/, name: 'Starbucks', category: 'restaurants' },
  { match: /\bTIBITS\b/, name: 'Tibits', category: 'restaurants' },
  { match: /\bSPETTACOLO\b/, name: 'Caffè Spettacolo', category: 'restaurants' },
  { match: /\bRESTAURANT\b|\bPIZZERIA\b|\bTRATTORIA\b|\bKEBAB\b|\bTAKE ?AWAY\b/, name: '', category: 'restaurants' },
  { match: /\bIKEA\b/, name: 'Ikea', category: 'household' },
  { match: /\bJUMBO\b/, name: 'Jumbo', category: 'household' },
  { match: /\bDIGITEC\b|\bGALAXUS\b/, name: 'Digitec Galaxus', category: 'shopping' },
  { match: /\bZALANDO\b/, name: 'Zalando', category: 'shopping' },
  { match: /\bMANOR\b/, name: 'Manor', category: 'shopping' },
  { match: /\bH ?& ?M\b/, name: 'H&M', category: 'shopping' },
  { match: /\bSTEAM ?(GAMES|POWERED)/, name: 'Steam', category: 'leisure' },
  { match: /\bEX ?LIBRIS\b/, name: 'Ex Libris', category: 'leisure' },
  { match: /\bKITAG\b|\bPATH[EÉ]\b|\bKINO\b/, name: 'Kino', category: 'leisure' },
  { match: /\bTICKETCORNER\b/, name: 'Ticketcorner', category: 'leisure' },
  { match: /\bNETFLIX\b/, name: 'Netflix', category: 'subscriptions' },
  { match: /\bSPOTIFY\b/, name: 'Spotify', category: 'subscriptions' },
  { match: /\bDISNEY ?(PLUS|\+)/, name: 'Disney+', category: 'subscriptions' },
  { match: /\bAPPLE\.COM\/BILL\b|\bITUNES\b/, name: 'Apple', category: 'subscriptions' },
  { match: /\bHEADSPACE\b/, name: 'Headspace', category: 'subscriptions' },
  { match: /\bAUDIBLE\b/, name: 'Audible', category: 'subscriptions' },
  { match: /\bSWISSCOM\b/, name: 'Swisscom', category: 'phone-internet' },
  { match: /\bSUNRISE\b/, name: 'Sunrise', category: 'phone-internet' },
  { match: /\bSALT MOBILE\b/, name: 'Salt', category: 'phone-internet' },
  { match: /\bINIT7\b/, name: 'Init7', category: 'phone-internet' },
  { match: /\bCSS (KRANKEN|VERSICHERUNG)/, name: 'CSS', category: 'health-insurance' },
  { match: /\bHELSANA\b/, name: 'Helsana', category: 'health-insurance' },
  { match: /\bSWICA\b/, name: 'Swica', category: 'health-insurance' },
  { match: /\bSANITAS\b/, name: 'Sanitas', category: 'health-insurance' },
  { match: /\bMOBILIAR\b/, name: 'Die Mobiliar', category: 'other-insurance' },
  { match: /\bAXA\b/, name: 'AXA', category: 'other-insurance' },
  { match: /\bSERAFE\b/, name: 'Serafe', category: 'taxes' },
  { match: /\bEIDG\.? STEUER/, name: 'Federal tax', category: 'taxes' },
  { match: /\bSTEUER(AMT|VERWALTUNG|N)\b|\bGEMEINDESTEUER/, name: 'Tax office', category: 'taxes' },
  { match: /\bSBB (GA|HALBTAX|ABO)\b|\bSWISSPASS\b/, name: 'SBB travelcard', category: 'transport-pass' },
  { match: /\bSBB\b/, name: 'SBB', category: 'transport' },
  { match: /\bMOBILITY (CARSHARING|GENOSSENSCHAFT)|\bPUBLIBIKE\b/, name: 'Mobility', category: 'transport' },
  { match: /\bAPOTHEKE\b|\bPHARMACIE\b|\bAMAVITA\b/, name: 'Pharmacy', category: 'health' },
  { match: /\bEWZ\b|\bBKW\b|\bIB AARAU\b|\bEKZ\b|\bENIWA\b/, name: 'Electricity', category: 'energy' },
  { match: /\bEASYJET\b/, name: 'easyJet', category: 'travel' },
  { match: /\bBOOKING\.COM\b/, name: 'Booking.com', category: 'travel' },
  { match: /\bSWISS INTL\b|\bSWISS AIR\b/, name: 'Swiss', category: 'travel' },
  { match: /\bAIRBNB\b/, name: 'Airbnb', category: 'travel' },
  { match: /\bSWISSQUOTE\b/, name: 'Swissquote', category: 'invested' },
  { match: /\bINTERACTIVE BROKERS\b|\bIBKR\b/, name: 'Interactive Brokers', category: 'invested' },
  { match: /\bDEGIRO\b/, name: 'Degiro', category: 'invested' },
  { match: /\bTRUE ?WEALTH\b/, name: 'True Wealth', category: 'invested' },
  { match: /\bSELMA FINANCE\b/, name: 'Selma', category: 'invested' },
  { match: /\bVIAC\b/, name: 'VIAC', category: 'invested' },
  { match: /\bFINPENSION\b/, name: 'finpension', category: 'invested' },
  { match: /\bFRANKLY\b/, name: 'frankly', category: 'invested' },
  { match: /\bETF\b|\bFONDSSPARPLAN\b|\bWERTSCHRIFTENKAUF\b/, name: '', category: 'invested' },
]

export const CARD_ISSUERS = /\bVISECA\b|\bSWISSCARD\b|\bCEMBRA\b|\bCORN[EÈ]R ?CARD\b|\bKREDITKARTENRECHNUNG\b|\bCREDIT CARD BILL\b|\bUBS CARD CENTER\b/
export const CARD_PAYMENT_RECEIVED = /\bIHRE ZAHLUNG\b|\bZAHLUNGSEINGANG\b|\bPAYMENT RECEIVED\b|\bIHR ZAHLUNGSEINGANG\b|\bBESTEN DANK\b/
export const SALARY = /\bLOHN(ZAHLUNG)?\b|\bSAL[AÄ](E)?R(ZAHLUNG)?\b|\bSALARY\b|\bGEHALT\b|\bSALAIRE\b/
