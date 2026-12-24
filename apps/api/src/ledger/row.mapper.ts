import { type RowDto, shopName } from '@rappen/core'
import type { Viewer } from '../common/viewer.js'
import type { RowRecord } from './ledger.reader.js'

const typeOf = (row: RowRecord): RowDto['type'] => {
  if (row.kind === 'TRANSFER') return 'transfer'
  if (row.kind === 'CARD_BILL') return 'card-bill'
  return row.isCardBill ? 'missing-card' : 'normal'
}

export const toRowDto = (row: RowRecord, viewer: Viewer): RowDto => ({
  id: row.id,
  date: row.date,
  amount: row.amount,
  currency: row.currency,
  merchantId: row.merchantId,
  merchantName: shopName(row.merchant?.name ?? 'Unknown', viewer.language),
  text: row.rawText,
  // Which of their accounts it is on stays with the partner.
  accountName: row.account.ownerId === null || row.account.ownerId === viewer.userId ? row.account.name : null,
  owner: row.account.ownerId === null ? 'both' : row.account.ownerId === viewer.userId ? 'me' : 'partner',
  type: typeOf(row),
  byHand: row.kindIsManual,
  canPayCard: row.account.ownerId === viewer.userId && row.account.kind !== 'CARD' && row.kind === 'NORMAL' && !row.isCardBill && row.visibility === 'SHARED' && row.amount < 0,
  visibility: row.visibility,
  paidFor: row.account.ownerId === null || !row.paidFor ? null : (row.paidFor.toLowerCase() as Lowercase<typeof row.paidFor>),
  canHide: row.account.ownerId === viewer.userId && row.kind === 'NORMAL',
  splits: row.splits.map(({ amount, categoryId, source }) => ({ amount, categoryId, source })),
  // Ordered here: the database compares letter codes, which puts "bern" after "Zermatt".
  tags: row.tags.toSorted((a, b) => a.tag.name.localeCompare(b.tag.name)).map((t) => t.tagId),
})
