import type { CategoryDto, RowDto } from '@rappen/core'

const KIND: Record<RowDto['type'], string> = { normal: 'Row', transfer: 'Transfer', 'card-bill': 'Card bill', 'missing-card': 'Card bill without details' }
const VISIBLE: Record<RowDto['visibility'], string> = { SHARED: 'Both', TOTAL_ONLY: 'Only you, total shared', HIDDEN: 'Only you' }
const HEADER = ['Date', 'Shop', 'Category', 'Amount', 'Currency', 'Account', 'Kind', 'Visible to', 'Bank text']

const francs = (rappen: number) => `${rappen < 0 ? '-' : ''}${Math.trunc(Math.abs(rappen) / 100)}.${String(Math.abs(rappen) % 100).padStart(2, '0')}`

/** Bank text comes from strangers. A cell that starts like a formula would run when the file is opened. */
const words = (value: string) => {
  const safe = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

/** One line per part, so that a split purchase adds up per category. Semicolons, because Swiss Excel expects them. */
export function toCsv(rows: readonly RowDto[], categories: readonly CategoryDto[]): string {
  const plain = new Map(categories.map((c) => [c.id, c.name]))
  const names = new Map(categories.map((c) => [c.id, c.parentId ? `${plain.get(c.parentId)}: ${c.name}` : c.name]))
  const lines = rows.flatMap((row) =>
    row.splits.map((part) =>
      [
        row.date, words(row.merchantName), words(names.get(part.categoryId ?? '') ?? ''), francs(part.amount), row.currency,
        words(row.accountName), KIND[row.type], VISIBLE[row.visibility], words(row.text.replace(/\s+/g, ' ')),
      ].join(';'),
    ),
  )
  return `\uFEFF${[HEADER.join(';'), ...lines].join('\r\n')}\r\n`
}
