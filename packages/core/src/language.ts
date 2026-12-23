import { type CategoryKey, PART_IDEAS } from './categories.js'

export type Language = 'en' | 'de' | 'it' | 'es' | 'fr'
/** Each by its own name, so that everybody finds theirs. */
export const LANGUAGES: readonly (readonly [Language, string])[] = [['en', 'English'], ['de', 'Deutsch'], ['it', 'Italiano'], ['es', 'Español'], ['fr', 'Français']]
export const isLanguage = (value: unknown): value is Language => LANGUAGES.some(([code]) => code === value)

type Other = Exclude<Language, 'en'>
type Names = Record<string, Record<Other, string>>
const names = (de: string, it: string, es: string, fr: string): Record<Other, string> => ({ de, it, es, fr })

/**
 * The database keeps the English name of everything the app brought along. People see it in their language.
 * As soon as somebody gives a category another name, it is theirs and stays as it is written.
 */
const MAINS: Names = {
  Housing: names('Wohnen', 'Abitazione', 'Vivienda', 'Logement'),
  'Health insurance': names('Krankenkasse', 'Cassa malati', 'Seguro médico', 'Caisse maladie'),
  'Other insurance': names('Andere Versicherungen', 'Altre assicurazioni', 'Otros seguros', 'Autres assurances'),
  'Phone and internet': names('Telefon und Internet', 'Telefono e internet', 'Teléfono e internet', 'Téléphone et internet'),
  Energy: names('Energie', 'Energia', 'Energía', 'Énergie'),
  Subscriptions: names('Abos', 'Abbonamenti', 'Suscripciones', 'Abonnements'),
  Taxes: names('Steuern', 'Imposte', 'Impuestos', 'Impôts'),
  'Public transport pass': names('ÖV-Abo', 'Abbonamento mezzi pubblici', 'Abono de transporte', 'Abonnement de transports'),
  Groceries: names('Lebensmittel', 'Spesa', 'Alimentación', 'Courses'),
  'Restaurants and takeaway': names('Restaurants und Take-away', 'Ristoranti e asporto', 'Restaurantes y comida para llevar', 'Restaurants et plats à emporter'),
  Shopping: names('Shopping', 'Shopping', 'Compras', 'Shopping'),
  Leisure: names('Freizeit', 'Tempo libero', 'Ocio', 'Loisirs'),
  Travel: names('Reisen', 'Viaggi', 'Viajes', 'Voyages'),
  Transport: names('Verkehr', 'Trasporti', 'Transporte', 'Transports'),
  Health: names('Gesundheit', 'Salute', 'Salud', 'Santé'),
  Gifts: names('Geschenke', 'Regali', 'Regalos', 'Cadeaux'),
  Household: names('Haushalt', 'Casa', 'Hogar', 'Maison'),
  Other: names('Anderes', 'Altro', 'Otros', 'Divers'),
  Income: names('Einkommen', 'Entrate', 'Ingresos', 'Revenus'),
  Invested: names('Angelegt', 'Investimenti', 'Inversiones', 'Placements'),
}

const PARTS: Names = {
  Restaurant: names('Restaurant', 'Ristorante', 'Restaurante', 'Restaurant'),
  Takeaway: names('Take-away', 'Asporto', 'Comida para llevar', 'À emporter'),
  'Lunch at work': names('Mittagessen bei der Arbeit', 'Pranzo al lavoro', 'Almuerzo en el trabajo', 'Repas de midi au travail'),
  Clothes: names('Kleider', 'Vestiti', 'Ropa', 'Vêtements'),
  Electronics: names('Elektronik', 'Elettronica', 'Electrónica', 'Électronique'),
  Books: names('Bücher', 'Libri', 'Libros', 'Livres'),
  Sport: names('Sport', 'Sport', 'Deporte', 'Sport'),
  Culture: names('Kultur', 'Cultura', 'Cultura', 'Culture'),
  'Going out': names('Ausgang', 'Uscite', 'Salir', 'Sorties'),
  Hotel: names('Hotel', 'Hotel', 'Hotel', 'Hôtel'),
  Flights: names('Flüge', 'Voli', 'Vuelos', 'Vols'),
  'Eating out': names('Auswärts essen', 'Mangiare fuori', 'Comer fuera', 'Manger dehors'),
  Fuel: names('Benzin', 'Benzina', 'Gasolina', 'Essence'),
  Parking: names('Parkieren', 'Parcheggio', 'Aparcamiento', 'Parking'),
  Train: names('Zug', 'Treno', 'Tren', 'Train'),
  Doctor: names('Arztbesuch', 'Medico', 'Médico', 'Médecin'),
  Pharmacy: names('Apotheke', 'Farmacia', 'Farmacia', 'Pharmacie'),
  Dentist: names('Zahnarzt', 'Dentista', 'Dentista', 'Dentiste'),
  Furniture: names('Möbel', 'Mobili', 'Muebles', 'Meubles'),
  Repairs: names('Reparaturen', 'Riparazioni', 'Reparaciones', 'Réparations'),
  Garden: names('Garten', 'Giardino', 'Jardín', 'Jardin'),
  Rent: names('Miete', 'Affitto', 'Alquiler', 'Loyer'),
  'Extra costs': names('Nebenkosten', 'Spese accessorie', 'Gastos adicionales', 'Charges'),
  Car: names('Auto', 'Auto', 'Coche', 'Voiture'),
  'Home contents': names('Hausrat', 'Mobilia domestica', 'Contenido del hogar', 'Ménage'),
  Liability: names('Haftpflicht', 'Responsabilità civile', 'Responsabilidad civil', 'Responsabilité civile'),
  Streaming: names('Streaming', 'Streaming', 'Streaming', 'Streaming'),
  Apps: names('Apps', 'App', 'Aplicaciones', 'Applis'),
  Newspapers: names('Zeitungen', 'Giornali', 'Periódicos', 'Journaux'),
  ETF: names('ETF', 'ETF', 'ETF', 'ETF'),
  Shares: names('Aktien', 'Azioni', 'Acciones', 'Actions'),
  'Pillar 3a': names('Säule 3a', 'Pilastro 3a', 'Pilar 3a', 'Pilier 3a'),
  Salary: names('Lohn', 'Stipendio', 'Sueldo', 'Salaire'),
  'Child allowance': names('Kinderzulage', 'Assegni familiari', 'Ayuda por hijos', 'Allocations familiales'),
  Dividends: names('Dividenden', 'Dividendi', 'Dividendos', 'Dividendes'),
}

/** Not brands, but what the app itself calls a kind of shop. */
const SHOP_NAMES: Names = {
  'Federal tax': names('Bundessteuer', 'Imposta federale', 'Impuesto federal', 'Impôt fédéral'),
  'Tax office': names('Steueramt', 'Ufficio imposte', 'Oficina de impuestos', 'Administration fiscale'),
  'SBB travelcard': names('SBB-Abo', 'Abbonamento FFS', 'Abono de la SBB', 'Abonnement CFF'),
  Pharmacy: names('Apotheke', 'Farmacia', 'Farmacia', 'Pharmacie'),
  Electricity: names('Strom', 'Elettricità', 'Electricidad', 'Électricité'),
  Unknown: names('Unbekannt', 'Sconosciuto', 'Desconocido', 'Inconnu'),
}

const translated = (all: Names, name: string, language: Language) => (language !== 'en' && Object.hasOwn(all, name) ? all[name]![language] : name)
const levelOf = (parentId: string | null) => (parentId === null ? MAINS : PARTS)

interface Named {
  name: string
  parentId: string | null
}
/** What a person reads. */
export const shownName = ({ name, parentId }: Named, language: Language): string => translated(levelOf(parentId), name, language)
/** What the database keeps when a person writes this. */
export const storedName = ({ name, parentId }: Named, language: Language): string =>
  (language !== 'en' && Object.entries(levelOf(parentId)).find(([, own]) => own[language] === name)?.[0]) || name
export const shopName = (name: string, language: Language): string => translated(SHOP_NAMES, name, language)

export const ideasFor = (key: string, language: Language): string[] => (PART_IDEAS[key as CategoryKey] ?? []).map((name) => translated(PARTS, name, language))
