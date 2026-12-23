import { Injectable } from '@nestjs/common'
import { monthOf, type LedgerRow, type Month, type PlainDate } from '@rappen/core'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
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
  isCardBill: true,
  visibility: true,
  doubleAnswer: true,
  splits: { select: { amount: true, categoryId: true, source: true, rule: { select: { isPrivate: true, userId: true } } }, orderBy: { position: 'asc' } },
} satisfies Prisma.TransactionSelect

type StoredRow = Prisma.TransactionGetPayload<{ select: typeof rowSelect }>
export type RowRecord = Omit<StoredRow, 'splits'> & { splits: Omit<StoredRow['splits'][number], 'rule'>[] }

/** A rule the viewer may not know about looks like a choice made by hand. */
const forViewer = (viewer: Viewer, row: StoredRow): RowRecord => ({
  ...row,
  splits: row.splits.map(({ rule, ...split }) => {
    const byRule = split.source === 'RULE' || split.source === 'RULE_RANGE'
    const mayKnow = rule ? !rule.isPrivate || rule.userId === viewer.userId : row.account.ownerId === viewer.userId
    return byRule && !mayKnow ? { ...split, source: 'MANUAL' } : split
  }),
})

export interface RowFilter {
  /** A month, or a whole year. */
  period?: Month | string
  /** 'none' finds rows without a category. */
  categoryId?: string
  merchantId?: string
  text?: string
  ids?: string[]
  needsLook?: boolean
  limit?: number
  offset?: number
}

/** A category with everything that is below it. */
const inCategory = (id: string) => ({ category: { is: { OR: [{ id }, { parentId: id }] } } }) satisfies Prisma.SplitWhereInput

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
   * Own and joint accounts completely, plus what the partner shares. A partner's card bill stays
   * out: its total minus the shared purchases would give away the private ones.
   */
  private visibleTo(viewer: Viewer): Prisma.TransactionWhereInput {
    return {
      householdId: viewer.householdId,
      OR: [
        { account: { ownerId: viewer.userId } },
        { account: { ownerId: null }, visibility: 'SHARED' },
        { visibility: 'SHARED', kind: 'NORMAL' },
        { visibility: 'SHARED', kind: 'TRANSFER', account: { kind: { not: 'CARD' } } },
      ],
    }
  }

  private matching(viewer: Viewer, filter: RowFilter): Prisma.TransactionWhereInput {
    const where: Prisma.TransactionWhereInput[] = [this.visibleTo(viewer)]
    if (filter.ids) where.push({ id: { in: filter.ids } })
    // Dates are plain text, so a month or a year is simply what they start with.
    if (filter.period) where.push({ date: { gte: `${filter.period}-`, lt: `${filter.period}.` } })
    if (filter.merchantId) where.push({ merchantId: filter.merchantId })
    if (filter.needsLook) where.push(NEEDS_LOOK)
    if (filter.categoryId === 'none') where.push({ kind: 'NORMAL', splits: { some: { categoryId: null } } })
    else if (filter.categoryId) where.push({ kind: 'NORMAL', splits: { some: inCategory(filter.categoryId) } })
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
      orderBy: [{ date: 'desc' }, { amount: 'asc' }, { id: 'asc' }],
      ...(filter.limit ? { take: filter.limit } : {}),
      ...(filter.offset ? { skip: filter.offset } : {}),
    })
    return rows.map((row) => forViewer(viewer, row))
  }

  /** How many rows match and what they add up to. With a category, only the parts in that category count. */
  async totals(viewer: Viewer, filter: RowFilter): Promise<{ count: number; total: number }> {
    const where = this.matching(viewer, filter)
    const [count, { _sum }] = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.split.aggregate({
        where: {
          transaction: { AND: [where, { kind: 'NORMAL' }] },
          ...(filter.categoryId ? (filter.categoryId === 'none' ? { categoryId: null } : inCategory(filter.categoryId)) : {}),
        },
        _sum: { amount: true },
      }),
    ])
    return { count, total: _sum.amount ?? 0 }
  }

  /** What the parts of a category add up to, of all rows that match. Nothing for a category without parts. */
  async parts(viewer: Viewer, filter: RowFilter): Promise<{ categoryId: string; total: number }[]> {
    const { categoryId } = filter
    if (!categoryId || categoryId === 'none') return []
    if (!(await this.prisma.category.count({ where: { parentId: categoryId, householdId: viewer.householdId } }))) return []
    const sums = await this.prisma.split.groupBy({
      by: ['categoryId'],
      where: { transaction: { AND: [this.matching(viewer, filter), { kind: 'NORMAL' }] }, ...inCategory(categoryId) },
      _sum: { amount: true },
    })
    return sums.map((s) => ({ categoryId: s.categoryId!, total: s._sum.amount ?? 0 })).sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
  }

  async canSee(viewer: Viewer, ids: readonly string[]): Promise<boolean> {
    const unique = [...new Set(ids)]
    return (await this.prisma.transaction.count({ where: { AND: [this.visibleTo(viewer), { id: { in: unique } }] } })) === unique.length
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
      merchantName: r.merchant?.name ?? 'Unknown',
      isMissingCard: r.isCardBill && r.kind === 'NORMAL',
      doubleAnswer: r.doubleAnswer,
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
      where: { AND: [this.visibleTo(viewer), { account: { OR: [{ ownerId: viewer.userId }, { ownerId: null }] } }] },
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
