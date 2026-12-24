import { Injectable } from '@nestjs/common'
import { type ChangedDto, type PaidFor, spendingSplits, splitsBalance, type UndoDto, type Visibility } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { LedgerReader, type RowRecord } from './ledger.reader.js'
import { Relinker } from './relink.js'
import { toRowDto } from './row.mapper.js'
import { lockRows, moveRows } from './sort-again.js'

export interface CategoryCommand {
  ids: string[]
  categoryId: string
  /** 'always' also writes a rule and sorts earlier rows of the same shop. */
  scope: 'one' | 'always'
  /** Limits the rule to similar amounts, in absolute Rappen. */
  range?: { min: number | null; max: number | null } | undefined
}

/** Parts of a purchase are purchases. A part of zero, or one the other way, is a slip of the finger. */
function checkParts(amount: number, splits: { amount: number }[]) {
  if (!splits.every((s) => Math.sign(s.amount) === Math.sign(amount)) || !splitsBalance(amount, splits)) throw new AppError('splits-do-not-balance')
}

/** Every change a person makes to rows. Each one returns what is needed to take it back. */
@Injectable()
export class LedgerWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly relinker: Relinker,
  ) {}

  private async visibleRows(viewer: Viewer, ids: string[]): Promise<RowRecord[]> {
    const rows = await this.reader.rows(viewer, { ids })
    if (rows.length !== new Set(ids).size || rows.length === 0) throw notFound()
    return rows
  }

  private async checkCategories(viewer: Viewer, ids: (string | null)[]) {
    const wanted = [...new Set(ids.filter((id) => id !== null))]
    const found = await this.prisma.category.count({ where: { householdId: viewer.householdId, id: { in: wanted } } })
    if (found !== wanted.length) throw notFound()
  }

  /** Visibility is only part of it when that is what changed, or a late undo would show a row that was hidden since. */
  private snapshot(rows: RowRecord[], { ruleId = null, withVisibility = false }: { ruleId?: string | null; withVisibility?: boolean } = {}): UndoDto {
    return { ruleId, rows: rows.map((r) => ({ id: r.id, visibility: withVisibility ? r.visibility : null, splits: r.splits })) }
  }

  private lock(tx: Tx, rows: RowRecord[]) {
    return lockRows(tx, rows.map((r) => r.id))
  }

  private async replaceSplits(tx: Tx, transactionId: string, splits: { amount: number; categoryId: string | null; source: RowRecord['splits'][number]['source']; ruleId?: string | null }[]) {
    await tx.split.deleteMany({ where: { transactionId } })
    await tx.split.createMany({ data: splits.map((s, position) => ({ ...s, transactionId, position })) })
  }

  /**
   * Rows a rule would change: same shop, one category, never decided by hand. A rule from a private
   * row only touches other private ones: a shared row that changes by itself would tell of it.
   */
  private async ruleTargets(viewer: Viewer, chosen: RowRecord[], categoryId: string, range: CategoryCommand['range']) {
    const ids = new Set(chosen.map((r) => r.id))
    const isPrivate = chosen.some((r) => r.visibility !== 'SHARED')
    return (await this.reader.rows(viewer, { merchantId: chosen[0]!.merchantId! })).filter(
      (r) =>
        !ids.has(r.id) &&
        (!isPrivate || r.visibility !== 'SHARED') &&
        r.kind === 'NORMAL' &&
        r.splits.length === 1 &&
        r.splits[0]!.source !== 'MANUAL' &&
        r.splits[0]!.categoryId !== categoryId &&
        (!range || ((range.min === null || Math.abs(r.amount) >= range.min) && (range.max === null || Math.abs(r.amount) <= range.max))),
    )
  }

  async countAffected(viewer: Viewer, id: string, categoryId: string, range?: CategoryCommand['range']): Promise<number> {
    const [row] = await this.visibleRows(viewer, [id])
    if (!row!.merchantId) return 0
    return (await this.ruleTargets(viewer, [row!], categoryId, range)).length
  }

  async setCategory(viewer: Viewer, command: CategoryCommand): Promise<ChangedDto> {
    const rows = await this.visibleRows(viewer, command.ids)
    await this.checkCategories(viewer, [command.categoryId])
    if (rows.some((r) => r.kind !== 'NORMAL')) throw new AppError('invalid')
    const merchantId = rows[0]!.merchantId
    const always = command.scope === 'always' && merchantId !== null
    if (always && rows.some((r) => r.merchantId !== merchantId)) throw new AppError('invalid')

    const others = always ? await this.ruleTargets(viewer, rows, command.categoryId, command.range) : []
    const ruleId = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, [...rows, ...others])
      const rule = always
        ? await tx.rule.create({
            data: {
              householdId: viewer.householdId,
              userId: viewer.userId,
              merchantId,
              categoryId: command.categoryId,
              minAmount: command.range?.min ?? null,
              maxAmount: command.range?.max ?? null,
              isPrivate: rows.some((r) => r.visibility !== 'SHARED'),
            },
            select: { id: true },
          })
        : null
      const { categoryId } = command
      // What somebody picked is a manual choice, even when it also becomes a rule.
      for (const row of rows) await this.replaceSplits(tx, row.id, [{ amount: row.amount, categoryId, source: 'MANUAL' }])
      for (const row of others) {
        await this.replaceSplits(tx, row.id, [
          { amount: row.amount, categoryId, source: command.range ? 'RULE_RANGE' : 'RULE', ...(rule ? { ruleId: rule.id } : {}) },
        ])
      }
      return rule?.id ?? null
    })
    return { changed: rows.length + others.length, undo: this.snapshot([...rows, ...others], { ruleId }) }
  }

  /**
   * Another category for everything a rule sorts, now and later. What somebody picked by hand stays.
   * A private rule leaves rows alone that the partner can see: they would change by themselves.
   */
  async changeRule(viewer: Viewer, id: string, categoryId: string): Promise<number> {
    await this.checkCategories(viewer, [categoryId])
    const { isPrivate, merchantId, minAmount, maxAmount } = await this.prisma.rule.findUniqueOrThrow({ where: { id } })
    // Teaching a shop twice leaves the older rule behind. For the person it is one.
    const same = await this.prisma.rule.findMany({ where: { userId: viewer.userId, merchantId, minAmount, maxAmount }, select: { id: true } })
    const ruleIds = same.map((r) => r.id)
    const rows = (await this.reader.rows(viewer, { ruleIds })).filter((r) => !isPrivate || r.visibility !== 'SHARED')
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, rows)
      await tx.rule.updateMany({ where: { id: { in: ruleIds } }, data: { categoryId } })
      await tx.split.updateMany({ where: { ruleId: { in: ruleIds }, transactionId: { in: rows.map((r) => r.id) } }, data: { categoryId } })
    })
    return rows.length
  }

  async setSplits(viewer: Viewer, id: string, splits: { amount: number; categoryId: string }[]): Promise<ChangedDto> {
    const [row] = await this.visibleRows(viewer, [id])
    if (row!.kind !== 'NORMAL') throw new AppError('invalid')
    checkParts(row!.amount, splits)
    await this.checkCategories(viewer, splits.map((s) => s.categoryId))
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, [row!])
      await this.replaceSplits(tx, id, splits.map((s) => ({ ...s, source: 'MANUAL' as const })))
    })
    return { changed: 1, undo: this.snapshot([row!]) }
  }

  async setVisibility(viewer: Viewer, ids: string[], visibility: Visibility): Promise<ChangedDto> {
    const rows = await this.visibleRows(viewer, ids)
    // Somebody else's row, or one on the joint account: nothing here for you to change.
    if (rows.some((r) => r.account.ownerId !== viewer.userId)) throw notFound()
    if (rows.some((r) => r.kind !== 'NORMAL')) throw new AppError('transfer-is-shared')
    await this.prisma.$transaction(async (tx) => {
      await tx.transaction.updateMany({ where: { id: { in: ids } }, data: { visibility } })
      if (visibility !== 'SHARED') await this.keepRulesPrivate(tx, viewer, rows)
    })
    return { changed: rows.length, undo: this.snapshot(rows, { withVisibility: true }) }
  }

  /** A rule must not tell what the row no longer does: its amounts, or a shop nobody shares any more. */
  private async keepRulesPrivate(tx: Tx, viewer: Viewer, rows: RowRecord[]) {
    const merchantIds = [...new Set(rows.flatMap((r) => r.merchantId ?? []))]
    const stillShared = await tx.transaction.findMany({
      where: { householdId: viewer.householdId, visibility: 'SHARED', merchantId: { in: merchantIds } },
      select: { merchantId: true },
      distinct: ['merchantId'],
    })
    const shared = stillShared.flatMap((r) => r.merchantId ?? [])
    await tx.rule.updateMany({
      where: {
        userId: viewer.userId,
        merchantId: { in: merchantIds },
        OR: [{ minAmount: { not: null } }, { maxAmount: { not: null } }, { merchantId: { notIn: shared } }],
      },
      data: { isPrivate: true },
    })
  }

  async restore(viewer: Viewer, undo: UndoDto): Promise<void> {
    if (undo.moves?.length) await this.moveBack(viewer, undo.moves)
    if (!undo.rows.length) return
    const rows = await this.visibleRows(viewer, undo.rows.map((r) => r.id))
    await this.checkCategories(viewer, undo.rows.flatMap((r) => r.splits.map((s) => s.categoryId)))
    const before = new Map(undo.rows.map((r) => [r.id, r]))
    if (rows.some((r) => r.kind !== 'NORMAL')) throw new AppError('invalid')
    for (const row of rows) checkParts(row.amount, before.get(row.id)!.splits)
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, rows)
      if (undo.ruleId) await tx.rule.deleteMany({ where: { id: undo.ruleId, userId: viewer.userId } })
      // A rule forgotten since stays forgotten, and one the viewer may not know of is nothing to them.
      const wanted = undo.rows.flatMap((r) => r.splits.flatMap((s) => s.ruleId ?? []))
      const known = await tx.rule.findMany({ where: { id: { in: wanted }, householdId: viewer.householdId, OR: [{ isPrivate: false }, { userId: viewer.userId }] }, select: { id: true } })
      const ruleIds = new Set(known.map((r) => r.id))
      for (const row of rows) {
        const { visibility, splits } = before.get(row.id)!
        if (visibility && visibility !== row.visibility && row.account.ownerId === viewer.userId) {
          await tx.transaction.update({ where: { id: row.id }, data: { visibility } })
          if (visibility !== 'SHARED') await this.keepRulesPrivate(tx, viewer, [row])
        }
        await this.replaceSplits(tx, row.id, splits.map((s) => ({ ...s, ruleId: s.ruleId && ruleIds.has(s.ruleId) ? s.ruleId : null })))
      }
    })
  }

  /** Rows that somebody changed since, or that are gone or private now, stay as they are. */
  private async moveBack(viewer: Viewer, moves: NonNullable<UndoDto['moves']>) {
    await this.checkCategories(viewer, moves.flatMap((m) => [m.from, m.to]))
    const now = new Map((await this.reader.sortedByTheApp(viewer)).map((r) => [r.id, r]))
    const ids = moves.flatMap((m) => m.ids)
    const movable = moves.map((m) => ({ ...m, ids: m.ids.filter((id) => now.has(id)) }))
    if (!ids.some((id) => now.has(id)) && !(await this.reader.rows(viewer, { ids, limit: 1 })).length) throw notFound()
    await this.prisma.$transaction(async (tx) => {
      await lockRows(tx, movable.flatMap((m) => m.ids))
      for (const { from, source, to, ids: own } of movable) {
        await moveRows(tx, own, { categoryId: to, source: 'SHOP' }, { categoryId: from, source })
      }
    })
  }

  /** Who rows were for, between the two. Null leaves it to their category again. */
  async setPaidFor(viewer: Viewer, ids: string[], paidFor: PaidFor | null): Promise<void> {
    const rows = await this.visibleRows(viewer, ids)
    const { householdId } = viewer
    const [categories, people, rules] = await Promise.all([
      this.prisma.category.findMany({ where: { householdId }, select: { id: true, kind: true } }),
      this.prisma.user.count({ where: { householdId } }),
      this.prisma.shareRule.count({ where: { householdId } }),
    ])
    const byId = new Map(categories.map((c) => [c.id, c]))
    // Only where it changes something: shared spending that one of the two paid, while they share.
    const counted = (r: RowRecord) => r.visibility === 'SHARED' && r.account.ownerId !== null && spendingSplits(toRowDto(r, viewer), byId).length > 0
    if (people < 2 || !rules || !rows.every(counted)) throw new AppError('invalid')
    await this.prisma.transaction.updateMany({ where: { id: { in: ids } }, data: { paidFor } })
  }

  /** The answer to "Was this charged twice?". Null asks again. */
  async answerDouble(viewer: Viewer, id: string, answer: 'FINE' | 'CLAIMED' | null): Promise<void> {
    const [row] = await this.visibleRows(viewer, [id])
    await this.prisma.transaction.update({ where: { id: row!.id }, data: { doubleAnswer: answer } })
  }

  /** Two rows, one movement between your accounts. */
  async linkTransfer(viewer: Viewer, id: string, peerId: string): Promise<void> {
    const rows = await this.visibleRows(viewer, [id, peerId])
    const [a, b] = rows
    if (!b || a!.accountId === b.accountId || a!.amount !== -b.amount) throw new AppError('invalid')
    if (rows.some((r) => r.kind !== 'NORMAL' || r.visibility !== 'SHARED')) throw new AppError('invalid')
    await this.prisma.$transaction([
      this.prisma.transaction.update({ where: { id: a!.id }, data: { kind: 'TRANSFER', kindIsManual: true, transferPeerId: b.id } }),
      this.prisma.transaction.update({ where: { id: b.id }, data: { kind: 'TRANSFER', kindIsManual: true, transferPeerId: a!.id } }),
    ])
  }

  /** Money that moved to or from an account of yours that is not imported here. */
  async markTransfer(viewer: Viewer, ids: string[]): Promise<void> {
    const rows = await this.visibleRows(viewer, ids)
    if (rows.some((r) => r.kind !== 'NORMAL' || r.visibility !== 'SHARED')) throw new AppError('invalid')
    await this.prisma.transaction.updateMany({ where: { id: { in: ids } }, data: { kind: 'TRANSFER', kindIsManual: true } })
  }

  /** Back to an ordinary row. Matching leaves it alone from now on, unless this only undoes a link. */
  async notTransfer(viewer: Viewer, ids: string[], askAgain = false): Promise<void> {
    const rows = await this.visibleRows(viewer, ids)
    if (rows.some((r) => r.kind === 'CARD_BILL')) throw new AppError('invalid')
    const peers = await this.prisma.transaction.findMany({ where: { transferPeerId: { in: ids } }, select: { id: true } })
    await this.prisma.$transaction(async (tx) => {
      const where = { id: { in: [...ids, ...peers.map((p) => p.id)] } }
      await tx.transaction.updateMany({ where, data: { kind: 'NORMAL', kindIsManual: !askAgain, transferPeerId: null } })
      // A card bill is never settled for good: once the card is imported, the bill must stop counting.
      await tx.transaction.updateMany({ where: { ...where, isCardBill: true }, data: { kindIsManual: false } })
      await this.relinker.linkCardBills(tx, viewer.householdId)
    })
  }
}
