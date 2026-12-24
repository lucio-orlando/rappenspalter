import { Injectable } from '@nestjs/common'
import { monthOf, type LedgerRow, type Month, type PlainDate, type RowsDto, shopName } from '@rappen/core'
import { dayOf } from '../common/clock.js'
import { notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { accountsOf, type Viewer } from '../common/viewer.js'
import type { Prisma } from '../generated/prisma/client.js'

export const rowSelect = {
  id: true,
  date: true,
  amount: true,
  currency: true,
  rawText: true,
  merchantId: true,
  merchant: { select: { name: true, key: true } },
  accountId: true,
  account: { select: { name: true, ownerId: true, kind: true } },
  kind: true,
  kindIsManual: true,
  isCardBill: true,
  visibility: true,
  doubleAnswer: true,
  paidFor: true,
  tags: { select: { tagId: true, tag: { select: { name: true } } } },
  splits: { select: { amount: true, categoryId: true, source: true, ruleId: true, rule: { select: { isPrivate: true, userId: true } } }, orderBy: { position: 'asc' } },
} satisfies Prisma.TransactionSelect

type StoredRow = Prisma.TransactionGetPayload<{ select: typeof rowSelect }>
export type RowRecord = Omit<StoredRow, 'splits'> & { splits: Omit<StoredRow['splits'][number], 'rule'>[] }

/** A rule the viewer may not know about looks like a choice made by hand. */
const forViewer = (viewer: Viewer, row: StoredRow): RowRecord => ({
  ...row,
  splits: row.splits.map(({ rule, ...split }) => {
    const byRule = split.source === 'RULE' || split.source === 'RULE_RANGE'
    const mayKnow = rule ? !rule.isPrivate || rule.userId === viewer.userId : row.account.ownerId === viewer.userId
    return byRule && !mayKnow ? { ...split, source: 'MANUAL', ruleId: null } : split
  }),
})

export interface RowFilter {
  /** A month, or a whole year. */
  period?: Month | string
  /** Days, both included. */
  from?: PlainDate
  to?: PlainDate
  /** Spending and income as the month counts them. */
  type?: 'spending' | 'income'
  /** Size of the whole row, in either direction. */
  min?: number
  max?: number
  /** One of the viewer's own or joint accounts, or everything the partner shares. */
  accountId?: string
  /** The largest first instead of the newest. */
  largest?: boolean
  /** 'none' finds rows without a category. */
  categoryId?: string
  merchantId?: string
  /** What these rules have sorted. */
  ruleIds?: string[]
  text?: string
  ids?: string[]
  tagId?: string
  withoutTagId?: string
  needsLook?: boolean
  limit?: number
  offset?: number
}

/** A category with everything that is below it. */
const inCategory = (id: string) => ({ category: { is: { OR: [{ id }, { parentId: id }] } } }) satisfies Prisma.SplitWhereInput

/** The parts of a row that a filter is about. Null when it is about whole rows. What is spending is the rule of `isSpentPart` in core, in SQL. */
function wantedParts({ categoryId, type }: RowFilter): Prisma.SplitWhereInput | null {
  const wanted: Prisma.SplitWhereInput[] = []
  if (categoryId) wanted.push(categoryId === 'none' ? { categoryId: null } : inCategory(categoryId))
  if (type === 'spending') wanted.push({ OR: [{ category: { is: { kind: { in: ['FIXED', 'FLEXIBLE'] } } } }, { categoryId: null, amount: { lt: 0 } }] })
  if (type === 'income') wanted.push({ OR: [{ category: { is: { kind: 'INCOME' } } }, { categoryId: null, amount: { gt: 0 } }] })
  return wanted.length ? { AND: wanted } : null
}

/**
 * What both people can see. A card bill stays with its owner: its total minus the shared purchases would give away the
 * private ones. That goes for both halves of the payment, also when they were matched like any transfer.
 */
const SHOWN_TO_BOTH = {
  visibility: 'SHARED',
  OR: [
    { account: { ownerId: null } },
    { kind: 'NORMAL' },
    { kind: 'TRANSFER', account: { kind: { not: 'CARD' } }, OR: [{ transferPeerId: null }, { transferPeer: { is: { account: { kind: { not: 'CARD' } } } } }] },
  ],
} as const satisfies Prisma.TransactionWhereInput

/** Rows a person still has to sort. A card bill without details explains itself. */
const NEEDS_LOOK = { kind: 'NORMAL', isCardBill: false, splits: { some: { categoryId: null } } } as const satisfies Prisma.TransactionWhereInput

/**
 * The only way to read transactions. Every method takes the viewer, and nothing
 * that viewer may not know leaves this class: no rows, counts, sums, or shop names.
 */
@Injectable()
export class LedgerReader {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Own accounts completely, plus what both can see.
   */
  private visibleTo(viewer: Viewer): Prisma.TransactionWhereInput {
    return {
      householdId: viewer.householdId,
      OR: [
        { account: { ownerId: viewer.userId } },
        SHOWN_TO_BOTH,
      ],
    }
  }

  private matching(viewer: Viewer, filter: RowFilter): Prisma.TransactionWhereInput {
    const where: Prisma.TransactionWhereInput[] = [this.visibleTo(viewer)]
    if (filter.ids) where.push({ id: { in: filter.ids } })
    // Dates are plain text, so a month or a year is simply what they start with.
    if (filter.period) where.push({ date: { gte: `${filter.period}-`, lt: `${filter.period}.` } })
    if (filter.merchantId) where.push({ merchantId: filter.merchantId })
    if (filter.ruleIds) where.push({ splits: { some: { ruleId: { in: filter.ruleIds } } } })
    if (filter.needsLook) where.push(NEEDS_LOOK)
    if (filter.tagId) where.push({ tags: { some: { tagId: filter.tagId } } })
    if (filter.withoutTagId) where.push({ tags: { none: { tagId: filter.withoutTagId } } })
    const parts = wantedParts(filter)
    if (parts) where.push({ kind: 'NORMAL', splits: { some: parts } })
    if (filter.from) where.push({ date: { gte: filter.from } })
    if (filter.to) where.push({ date: { lte: filter.to } })
    if (filter.min !== undefined) where.push({ OR: [{ amount: { gte: filter.min } }, { amount: { lte: -filter.min } }] })
    if (filter.max !== undefined) where.push({ amount: { gte: -filter.max, lte: filter.max } })
    if (filter.accountId === 'partner') where.push({ account: { AND: [{ ownerId: { not: null } }, { ownerId: { not: viewer.userId } }] } })
    // Which of the partner's accounts a row is on is not for the viewer to find out.
    else if (filter.accountId) where.push({ accountId: filter.accountId, account: accountsOf(viewer) })
    if (filter.text) {
      const contains = { contains: filter.text, mode: 'insensitive' } as const
      where.push({ OR: [{ rawText: contains }, { merchant: { name: contains } }] })
    }
    return { AND: where }
  }

  async rows(viewer: Viewer, filter: RowFilter = {}): Promise<RowRecord[]> {
    const rows = await this.prisma.transaction.findMany({
      where: this.matching(viewer, filter),
      select: rowSelect,
      orderBy: filter.largest ? [{ amount: filter.type === 'income' ? 'desc' : 'asc' }, { date: 'desc' }, { id: 'asc' }] : [{ date: 'desc' }, { amount: 'asc' }, { id: 'asc' }],
      ...(filter.limit ? { take: filter.limit } : {}),
      ...(filter.offset ? { skip: filter.offset } : {}),
    })
    return rows.map((row) => forViewer(viewer, row))
  }

  /** How many rows match and what they add up to. Of a split row, only the parts the filter is about count. */
  async totals(viewer: Viewer, filter: RowFilter): Promise<{ count: number; total: number }> {
    const where = this.matching(viewer, filter)
    const [count, { _sum }] = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.split.aggregate({
        where: {
          transaction: { AND: [where, { kind: 'NORMAL' }] },
          ...wantedParts(filter),
        },
        _sum: { amount: true },
      }),
    ])
    return { count, total: _sum.amount ?? 0 }
  }

  /** What all matching rows are made of: main categories for all spending, subcategories for one category. */
  async parts(viewer: Viewer, filter: RowFilter): Promise<RowsDto['parts']> {
    const { categoryId, type } = filter
    if (categoryId ? categoryId === 'none' : type !== 'spending') return []
    const categories = await this.prisma.category.findMany({ where: { householdId: viewer.householdId, parentId: { not: null } }, select: { id: true, parentId: true } })
    if (categoryId && !categories.some((c) => c.parentId === categoryId)) return []
    const mainOf = new Map(categories.map((c) => [c.id, c.parentId]))
    const sums = await this.prisma.split.groupBy({
      by: ['categoryId'],
      where: { transaction: { AND: [this.matching(viewer, filter), { kind: 'NORMAL' }] }, ...wantedParts(filter) },
      _sum: { amount: true },
    })
    const totals = new Map<string | null, number>()
    for (const { categoryId: id, _sum } of sums) {
      const key = categoryId ? id : (mainOf.get(id ?? '') ?? id)
      totals.set(key, (totals.get(key) ?? 0) + (_sum.amount ?? 0))
    }
    return [...totals].map(([id, total]) => ({ categoryId: id, total })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
  }

  /**
   * What each tag adds up to, of the rows the viewer can see. Only spending counts, so a row that became something else drops out.
   * With days given it is what the two share in them, the same for both people.
   */
  async tagTotals(viewer: Viewer, shared?: { from: PlainDate; to: PlainDate }): Promise<Map<string, { count: number; total: number; firstDate: PlainDate; lastDate: PlainDate }>> {
    const spending: RowFilter = { type: 'spending', ...shared }
    const rows = await this.prisma.transaction.findMany({
      where: { AND: [this.matching(viewer, spending), { tags: { some: {} } }, shared ? { visibility: 'SHARED' } : {}] },
      select: { date: true, tags: { select: { tagId: true } }, splits: { where: wantedParts(spending)!, select: { amount: true } } },
      orderBy: { date: 'asc' },
    })
    const totals = new Map<string, { count: number; total: number; firstDate: PlainDate; lastDate: PlainDate }>()
    for (const { date, tags, splits } of rows) {
      const spent = splits.reduce((sum, s) => sum - s.amount, 0)
      for (const { tagId } of tags) {
        const t = totals.get(tagId) ?? { count: 0, total: 0, firstDate: date, lastDate: date }
        totals.set(tagId, { count: t.count + 1, total: t.total + spent, firstDate: t.firstDate, lastDate: date })
      }
    }
    return totals
  }

  /** Rows somebody wants to change. One the viewer cannot see is as good as none. */
  async known(viewer: Viewer, ids: string[]): Promise<RowRecord[]> {
    const rows = await this.rows(viewer, { ids })
    if (rows.length !== new Set(ids).size || rows.length === 0) throw notFound()
    return rows
  }

  /** The other halves of transfers. Never private ones, and not for showing: only to undo both halves together. */
  async peerIds(ids: string[]): Promise<string[]> {
    return (await this.prisma.transaction.findMany({ where: { transferPeerId: { in: ids } }, select: { id: true } })).map((r) => r.id)
  }

  async canSee(viewer: Viewer, ids: readonly string[]): Promise<boolean> {
    const unique = [...new Set(ids)]
    return (await this.prisma.transaction.count({ where: { AND: [this.visibleTo(viewer), { id: { in: unique } }] } })) === unique.length
  }

  /** Whole rows that the app sorted by itself, or nobody yet, with the place they have now. With a day given only shared ones since then. */
  async sortedByTheApp(viewer: Viewer, sharedSince?: PlainDate) {
    const rows = await this.prisma.transaction.findMany({
      where: { AND: [this.visibleTo(viewer), { kind: 'NORMAL', isCardBill: false, splits: { every: { source: { in: ['SHOP', 'NONE'] }, ruleId: null } } }, sharedSince ? { visibility: 'SHARED', date: { gte: sharedSince } } : {}] },
      select: { id: true, date: true, rawText: true, amount: true, merchantId: true, visibility: true, paidFor: true, account: { select: { kind: true, ownerId: true } }, splits: { select: { categoryId: true, source: true } } },
    })
    return rows.flatMap(({ splits: [split, ...more], ...row }) => (split && !more.length ? [{ ...row, categoryId: split.categoryId, source: split.source as 'SHOP' | 'NONE' }] : []))
  }

  /** Months that both can see something in, oldest first. */
  async sharedMonths({ householdId }: Viewer): Promise<Month[]> {
    const days = await this.prisma.transaction.findMany({ where: { householdId, visibility: 'SHARED', kind: 'NORMAL' }, select: { date: true }, distinct: ['date'], orderBy: { date: 'asc' } })
    return [...new Set(days.map((d) => monthOf(d.date)))]
  }

  /** The day of the last import, of accounts with something shared. The others would tell that they exist. */
  async lastImport({ householdId }: Viewer): Promise<PlainDate | null> {
    const last = await this.prisma.importBatch.findFirst({
      where: { householdId, undoneAt: null, account: { transactions: { some: { visibility: 'SHARED', kind: 'NORMAL' } } } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    return last && dayOf(last.createdAt)
  }

  async countNeedingLook(viewer: Viewer): Promise<number> {
    return this.prisma.transaction.count({ where: { AND: [this.visibleTo(viewer), NEEDS_LOOK] } })
  }

  /** Rows both people share. Everything about "the two of you" is computed from these alone. */
  async sharedRows(viewer: Viewer): Promise<LedgerRow[]> {
    const rows = await this.prisma.transaction.findMany({
      where: { householdId: viewer.householdId, visibility: 'SHARED' },
      select: rowSelect,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    })
    return rows.map((r) => ({
      id: r.id,
      date: r.date,
      amount: r.amount,
      kind: r.kind,
      accountId: r.accountId,
      merchantId: r.merchantId,
      merchantName: shopName(r.merchant?.name ?? 'Unknown', viewer.language),
      isMissingCard: r.isCardBill && r.kind === 'NORMAL',
      doubleAnswer: r.doubleAnswer,
      paidFor: r.paidFor,
      splits: r.splits.map(({ amount, categoryId }) => ({ amount, categoryId })),
    }))
  }

  /** Shops the viewer has a visible row for. Anything else must not show up in rules. */
  async visibleMerchantIds(viewer: Viewer): Promise<Set<string>> {
    const rows = await this.prisma.transaction.findMany({
      where: { AND: [this.visibleTo(viewer), { merchantId: { not: null } }] },
      select: { merchantId: true },
      distinct: ['merchantId'],
    })
    return new Set(rows.map((r) => r.merchantId!))
  }

  /**
   * Which of these shops the viewer may take for known: by a row they can see, or because they taught it. Where the partner
   * reads along, only what both can see counts, or the name of a shop would tell of a hidden row.
   */
  async knownMerchantIds(tx: Tx, viewer: Viewer, ids: string[], withPartner: boolean): Promise<Set<string>> {
    const of = { merchantId: { in: ids } }
    const [rows, rules] = await Promise.all([
      tx.transaction.findMany({ where: { AND: [this.visibleTo(viewer), of, withPartner ? SHOWN_TO_BOTH : {}] }, select: { merchantId: true }, distinct: ['merchantId'] }),
      tx.rule.findMany({ where: { ...of, userId: viewer.userId, ...(withPartner ? { isPrivate: false } : {}) }, select: { merchantId: true } }),
    ])
    return new Set([...rows, ...rules].map((r) => r.merchantId!))
  }

  /** How many rows each rule has sorted. */
  async sortedByRules(viewer: Viewer): Promise<Map<string, number>> {
    // A rule never splits a row, so its parts are its rows.
    const counts = await this.prisma.split.groupBy({ by: ['ruleId'], where: { ruleId: { not: null }, transaction: this.visibleTo(viewer) }, _count: true })
    return new Map(counts.map((c) => [c.ruleId!, c._count]))
  }

  /** Months both have finished. Only then does a private total become known to the other person. */
  async closedMonths(viewer: Viewer): Promise<Set<Month>> {
    const [people, done] = await Promise.all([
      this.prisma.user.count({ where: { householdId: viewer.householdId } }),
      this.prisma.checkIn.groupBy({ by: ['month'], where: { householdId: viewer.householdId, ratedAt: { not: null } }, _count: true }),
    ])
    return new Set(done.filter((d) => d._count >= people).map((d) => d.month))
  }

  /** The goal picked in the check-in of that month. Like the ratings, it exists once both have finished. */
  async goalOf(viewer: Viewer, month: Month): Promise<string | null> {
    if (!(await this.closedMonths(viewer)).has(month)) return null
    const checkIn = await this.prisma.checkIn.findFirst({ where: { householdId: viewer.householdId, month, goal: { not: null } }, select: { goal: true } })
    return checkIn?.goal ?? null
  }

  /** "Total only" spending per month, as positive numbers. The partner's is left out until the month is closed. */
  async privateTotals(viewer: Viewer): Promise<{ closed: Set<Month>; mine: Map<Month, number>; partner: Map<Month, number> }> {
    const closed = await this.closedMonths(viewer)
    const rows = await this.prisma.transaction.findMany({
      where: { householdId: viewer.householdId, visibility: 'TOTAL_ONLY', kind: 'NORMAL' },
      select: { date: true, amount: true, account: { select: { ownerId: true } } },
    })
    const mine = new Map<Month, number>()
    const partner = new Map<Month, number>()
    for (const row of rows) {
      const month = monthOf(row.date)
      const isMine = row.account.ownerId === viewer.userId
      if (!isMine && !closed.has(month)) continue
      const totals = isMine ? mine : partner
      totals.set(month, (totals.get(month) ?? 0) - row.amount)
    }
    return { closed, mine, partner }
  }

  /** Last imported day of the viewer's own and joint accounts. */
  async lastDates(viewer: Viewer): Promise<Map<string, PlainDate>> {
    const rows = await this.prisma.transaction.groupBy({
      by: ['accountId'],
      where: { AND: [this.visibleTo(viewer), { account: accountsOf(viewer) }] },
      _max: { date: true },
    })
    return new Map(rows.map((r) => [r.accountId, r._max.date!]))
  }

  /** Answers about purchases that are still shared. */
  async sharedRatings(viewer: Viewer) {
    return this.prisma.rating.findMany({
      where: { user: { householdId: viewer.householdId }, transaction: { visibility: 'SHARED', kind: 'NORMAL' } },
      select: {
        userId: true,
        transactionId: true,
        score: true,
        createdAt: true,
        checkIn: { select: { month: true } },
        transaction: { select: { merchantId: true, splits: { select: { categoryId: true }, orderBy: { position: 'asc' }, take: 1 } } },
      },
      orderBy: { createdAt: 'asc' },
    })
  }
}
