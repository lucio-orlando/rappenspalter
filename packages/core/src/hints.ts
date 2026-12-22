import type { CategoryKey } from './categories.js'

/** Words that make a category likely, without being sure enough to sort on their own. */
const HINTS: readonly [RegExp, CategoryKey][] = [
  [/KAFI|CAF[EÉ]|\bBAR\b|BISTRO|B[ÄA]CKEREI|BEIZ|SUSHI|PIZZA|GELATERIA|IMBISS/, 'restaurants'],
  [/HOFLADEN|MARKT|METZGEREI|K[ÄA]SEREI|LEBENSMITTEL/, 'groceries'],
  [/BLUMEN|GESCHENK|FLEUROP|SPENDE/, 'gifts'],
  [/ARZT|\bDR\.? |ZAHN|PRAXIS|PHYSIO|OPTIK|DROGERIE/, 'health'],
  [/PARKHAUS|PARKING|TAXI|VELO|TANKSTELLE|GARAGE/, 'transport'],
  [/B[ÜU]CH|MUSEUM|THEATER|KONZERT|TICKET|SPORT|KLETTER|HALLENBAD|GAMES?/, 'leisure'],
  [/HOTEL|CAMPING|HOSTEL|FERIEN|REISE/, 'travel'],
  [/GARTEN|M[ÖO]BEL|WERKSTATT|REINIGUNG|EISENWAREN/, 'household'],
  [/MODE|SCHUH|BOUTIQUE|ATELIER/, 'shopping'],
]

export const hintFor = (text: string): CategoryKey | null => HINTS.find(([pattern]) => pattern.test(text.toUpperCase()))?.[1] ?? null
