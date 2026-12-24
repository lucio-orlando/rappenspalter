import type { CategoryDto, Language, RowDto } from '@rappen/core'

interface Words {
  header: readonly string[]
  kind: Record<RowDto['type'], string>
  visible: Record<RowDto['visibility'], string>
}
const WORDS: Record<Language, Words> = {
  en: {
    header: ['Date', 'Shop', 'Category', 'Amount', 'Currency', 'Account', 'Kind', 'Visible to', 'Bank text'],
    kind: { normal: 'Row', transfer: 'Transfer', 'card-bill': 'Card bill', 'missing-card': 'Card bill without details' },
    visible: { SHARED: 'Both', TOTAL_ONLY: 'Only you, total shared', HIDDEN: 'Only you' },
  },
  de: {
    header: ['Datum', 'Geschäft', 'Kategorie', 'Betrag', 'Währung', 'Konto', 'Art', 'Sichtbar für', 'Banktext'],
    kind: { normal: 'Buchung', transfer: 'Übertrag', 'card-bill': 'Kartenrechnung', 'missing-card': 'Kartenrechnung ohne Details' },
    visible: { SHARED: 'Beide', TOTAL_ONLY: 'Nur dich, Total geteilt', HIDDEN: 'Nur dich' },
  },
  it: {
    header: ['Data', 'Negozio', 'Categoria', 'Importo', 'Valuta', 'Conto', 'Tipo', 'Visibile a', 'Testo della banca'],
    kind: { normal: 'Movimento', transfer: 'Trasferimento', 'card-bill': 'Fattura della carta', 'missing-card': 'Fattura della carta senza dettagli' },
    visible: { SHARED: 'Entrambi', TOTAL_ONLY: 'Solo te, totale condiviso', HIDDEN: 'Solo te' },
  },
  es: {
    header: ['Fecha', 'Comercio', 'Categoría', 'Importe', 'Moneda', 'Cuenta', 'Tipo', 'Visible para', 'Texto del banco'],
    kind: { normal: 'Movimiento', transfer: 'Traspaso', 'card-bill': 'Factura de la tarjeta', 'missing-card': 'Factura de la tarjeta sin detalles' },
    visible: { SHARED: 'Ambos', TOTAL_ONLY: 'Solo tú, total compartido', HIDDEN: 'Solo tú' },
  },
  fr: {
    header: ['Date', 'Commerce', 'Catégorie', 'Montant', 'Monnaie', 'Compte', 'Type', 'Visible pour', 'Texte de la banque'],
    kind: { normal: 'Écriture', transfer: 'Transfert', 'card-bill': 'Facture de carte', 'missing-card': 'Facture de carte sans détails' },
    visible: { SHARED: 'Vous deux', TOTAL_ONLY: 'Toi seulement, total partagé', HIDDEN: 'Toi seulement' },
  },
}

const francs = (rappen: number) => `${rappen < 0 ? '-' : ''}${Math.trunc(Math.abs(rappen) / 100)}.${String(Math.abs(rappen) % 100).padStart(2, '0')}`

/** Bank text comes from strangers. A cell that starts like a formula would run when the file is opened. */
const words = (value: string) => {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** One line per part, so that a split purchase adds up per category. Semicolons, because Swiss Excel expects them. */
export function toCsv(rows: readonly RowDto[], categories: readonly CategoryDto[], language: Language): string {
  const { header, kind, visible } = WORDS[language]
  const plain = new Map(categories.map((c) => [c.id, c.name]))
  const names = new Map(categories.map((c) => [c.id, c.parentId ? `${plain.get(c.parentId)}: ${c.name}` : c.name]))
  const lines = rows.flatMap((row) =>
    row.splits.map((part) =>
      [
        row.date, words(row.merchantName), words(names.get(part.categoryId ?? '') ?? ''), francs(part.amount), row.currency,
        words(row.accountName ?? ''), kind[row.type], visible[row.visibility], words(row.text.replace(/\s+/g, ' ')),
      ].join(';'),
    ),
  )
  return `\uFEFF${[header.join(';'), ...lines].join('\r\n')}\r\n`
}
