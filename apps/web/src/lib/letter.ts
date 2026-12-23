export type Language = 'de' | 'fr' | 'it' | 'en'
export const LANGUAGES: readonly (readonly [Language, string])[] = [['de', 'Deutsch'], ['fr', 'Français'], ['it', 'Italiano'], ['en', 'English']]

interface Facts {
  contract: string
  endDate: string
  today: string
  name: string
}
const date = (value: string) => value.split('-').map(Number).reverse().join('.')

/**
 * These words are for the company, not for the person using the app, so they do not belong to the
 * strings of the interface. What the app cannot know stands in brackets.
 */
const LETTERS: Record<Language, (f: Facts) => string[]> = {
  de: (f) => [
    '[Vorname Name]\n[Strasse, PLZ Ort]', 'Einschreiben\n[Firma]\n[Adresse]', `[Ort], ${date(f.today)}`, `Kündigung: ${f.contract}\nVertrags- oder Kundennummer: [Nummer]`,
    'Guten Tag', `Hiermit kündige ich den oben genannten Vertrag fristgerecht per ${date(f.endDate)}, ersatzweise auf den nächstmöglichen Termin.`,
    'Bitte bestätigen Sie mir die Kündigung und das Datum des Vertragsendes schriftlich.', `Freundliche Grüsse\n\n\n${f.name} [Nachname]`,
  ],
  fr: (f) => [
    '[Prénom Nom]\n[Rue, NPA Lieu]', 'Recommandé\n[Entreprise]\n[Adresse]', `[Lieu], le ${date(f.today)}`, `Résiliation : ${f.contract}\nNuméro de contrat ou de client : [numéro]`,
    'Madame, Monsieur,', `Par la présente, je résilie le contrat mentionné ci-dessus dans les délais pour le ${date(f.endDate)}, à défaut pour la prochaine échéance possible.`,
    'Je vous prie de me confirmer par écrit la résiliation et la date de fin du contrat.', `Meilleures salutations\n\n\n${f.name} [Nom]`,
  ],
  it: (f) => [
    '[Nome Cognome]\n[Via, NPA Luogo]', 'Raccomandata\n[Ditta]\n[Indirizzo]', `[Luogo], ${date(f.today)}`, `Disdetta: ${f.contract}\nNumero di contratto o di cliente: [numero]`,
    'Gentili Signore, egregi Signori,', `con la presente disdico nei termini previsti il contratto sopra indicato per il ${date(f.endDate)} o, in subordine, per la prossima scadenza possibile.`,
    'Vi prego di confermarmi per iscritto la disdetta e la data di fine del contratto.', `Cordiali saluti\n\n\n${f.name} [Cognome]`,
  ],
  en: (f) => [
    '[First and last name]\n[Street, postcode, town]', 'Registered mail\n[Company]\n[Address]', `[Town], ${date(f.today)}`, `Cancellation: ${f.contract}\nContract or customer number: [number]`,
    'Dear Sir or Madam', `I hereby cancel the contract named above with due notice as of ${date(f.endDate)}, or failing that, as of the next possible date.`,
    'Please confirm the cancellation and the end date of the contract in writing.', `Kind regards\n\n\n${f.name} [Last name]`,
  ],
}

export const letter = (language: Language, facts: Facts): string => LETTERS[language](facts).join('\n\n')
