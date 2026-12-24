import { Injectable } from '@nestjs/common'
import { type ChangedDto, splitsBalance, type UndoRowsDto, type Visibility } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { rulesFor, type Viewer } from '../common/viewer.js'
import { sameRules } from './same-rules.js'
import { CategoriesService } from '../household/categories.service.js'
import { LedgerReader, type RowRecord } from './ledger.reader.js'
import { lockRows } from './sort-again.js'

export interface CategoryCommand {
  ids: string[]
  categoryId: string
  /** 'always' also writes a rule and sorts earlier rows of the same shop. */
  scope: 'one' | 'always'
  /** Limits the rule to similar amounts, in absolute Rappen. */
  range?: { min: number | null; max: number | null } | undefined
  /** Rows answered together with these that belong elsewhere. They teach nothing. */
  apart?: { id: string; categoryId: string }[] | undefined
}

type Part = Pick<RowRecord['splits'][number], 'amount' | 'categoryId'>
/** How the parts of a row look, to see whether they are still the same. */
const signOf = (parts: Part[]) => parts.map((p) => `${p.amount}:${p.categoryId ?? ''}`).join(' ')

/** Parts of a purchase are purchases. A part of zero, or one the other way, is a slip of the finger. */
function checkParts(amount: number, splits: { amount: number }[]) {
  if (!splits.every((s) => Math.sign(s.amount) === Math.sign(amount)) || !splitsBalance(amount, splits)) throw new AppError('splits-do-not-balance')
}

/** What a person changes about rows: their categories, parts and who sees them, each with what is needed to take it back. */
@Injectable()
export class LedgerWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly categories: CategoriesService,
  ) {}

  /** What is needed to take a change of categories back, as long as nobody has changed the row again. */
  private changedParts(rows: RowRecord[], after: (row: RowRecord) => Part[], ruleId: string | null = null): UndoRowsDto {
    return { kind: 'rows', ruleId, rows: rows.map((r) => ({ id: r.id, visibility: null, splits: r.splits, after: signOf(after(r)) })) }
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
    const incomeIds = await this.incomeIds(viewer)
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
        // What goes out is no income, and what came in as income is not answered by what goes to the same person.
        (incomeIds.has(categoryId) ? r.amount > 0 : !(r.amount > 0 && incomeIds.has(r.splits[0]!.categoryId ?? '') && chosen.every((c) => c.amount < 0))) &&
        (!range || ((range.min === null || Math.abs(r.amount) >= range.min) && (range.max === null || Math.abs(r.amount) <= range.max))),
    )
  }

  private async incomeIds({ householdId }: Viewer): Promise<Set<string>> {
    return new Set((await this.prisma.category.findMany({ where: { householdId, kind: 'INCOME' }, select: { id: true } })).map((c) => c.id))
  }

  async countAffected(viewer: Viewer, id: string, categoryId: string, range?: CategoryCommand['range']): Promise<number> {
    const [row] = await this.reader.known(viewer, [id])
    if (!row!.merchantId) return 0
    return (await this.ruleTargets(viewer, [row!], categoryId, range)).length
  }

  async setCategory(viewer: Viewer, command: CategoryCommand): Promise<ChangedDto> {
    const elsewhere = new Map(command.apart?.map((a) => [a.id, a.categoryId]))
    const rows = await this.reader.known(viewer, command.ids)
    const apart = elsewhere.size ? await this.reader.known(viewer, [...elsewhere.keys()]) : []
    await this.categories.check(viewer, [command.categoryId, ...elsewhere.values()])
    if ([...rows, ...apart].some((r) => r.kind !== 'NORMAL')) throw new AppError('invalid')
    const merchantId = rows[0]!.merchantId
    const always = command.scope === 'always' && merchantId !== null
    if (always && rows.some((r) => r.merchantId !== merchantId)) throw new AppError('invalid')

    const others = always ? (await this.ruleTargets(viewer, rows, command.categoryId, command.range)).filter((r) => !elsewhere.has(r.id)) : []
    const all = [...rows, ...apart, ...others]
    const ruleId = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, all)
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
      for (const row of [...rows, ...apart]) await this.replaceSplits(tx, row.id, [{ amount: row.amount, categoryId: elsewhere.get(row.id) ?? categoryId, source: 'MANUAL' }])
      for (const row of others) {
        await this.replaceSplits(tx, row.id, [
          { amount: row.amount, categoryId, source: command.range ? 'RULE_RANGE' : 'RULE', ...(rule ? { ruleId: rule.id } : {}) },
        ])
      }
      return rule?.id ?? null
    })
    return { changed: all.length, undo: this.changedParts(all, (r) => [{ amount: r.amount, categoryId: elsewhere.get(r.id) ?? command.categoryId }], ruleId) }
  }

  /**
   * Another category for everything a rule sorts, now and later. What somebody picked by hand stays.
   * A private rule leaves rows alone that the partner can see: they would change by themselves.
   */
  async changeRule(viewer: Viewer, id: string, categoryId: string): Promise<number> {
    await this.categories.check(viewer, [categoryId])
    const { isPrivate, ruleIds } = await sameRules(this.prisma, id)
    const isIncome = (await this.incomeIds(viewer)).has(categoryId)
    const rows = (await this.reader.rows(viewer, { ruleIds })).filter((r) => (!isPrivate || r.visibility !== 'SHARED') && (!isIncome || r.amount > 0))
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, rows)
      await tx.rule.updateMany({ where: { id: { in: ruleIds } }, data: { categoryId } })
      await tx.split.updateMany({ where: { ruleId: { in: ruleIds }, transactionId: { in: rows.map((r) => r.id) } }, data: { categoryId } })
    })
    return rows.length
  }

  async setSplits(viewer: Viewer, id: string, splits: { amount: number; categoryId: string }[]): Promise<ChangedDto> {
    const [row] = await this.reader.known(viewer, [id])
    if (row!.kind !== 'NORMAL') throw new AppError('invalid')
    checkParts(row!.amount, splits)
    await this.categories.check(viewer, splits.map((s) => s.categoryId))
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, [row!])
      await this.replaceSplits(tx, id, splits.map((s) => ({ ...s, source: 'MANUAL' as const })))
    })
    return { changed: 1, undo: this.changedParts([row!], () => splits) }
  }

  async setVisibility(viewer: Viewer, ids: string[], visibility: Visibility): Promise<ChangedDto> {
    const rows = await this.reader.known(viewer, ids)
    // Somebody else's row, or one on the joint account: nothing here for you to change.
    if (rows.some((r) => r.account.ownerId !== viewer.userId)) throw notFound()
    if (rows.some((r) => r.kind !== 'NORMAL')) throw new AppError('transfer-is-shared')
    await this.prisma.$transaction(async (tx) => {
      await tx.transaction.updateMany({ where: { id: { in: ids } }, data: { visibility } })
      if (visibility !== 'SHARED') await this.keepRulesPrivate(tx, viewer, rows)
    })
    // Only here is who sees it part of the undo, or a late one would show a row that was hidden since.
    return { changed: rows.length, undo: { kind: 'rows', ruleId: null, rows: rows.map((r) => ({ id: r.id, visibility: r.visibility, splits: r.splits, after: visibility })) } }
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

  async restore(viewer: Viewer, undo: UndoRowsDto): Promise<void> {
    const rows = await this.reader.known(viewer, undo.rows.map((r) => r.id))
    await this.categories.check(viewer, undo.rows.flatMap((r) => r.splits.map((s) => s.categoryId)))
    const before = new Map(undo.rows.map((r) => [r.id, r]))
    if (rows.some((r) => r.kind !== 'NORMAL')) throw new AppError('invalid')
    for (const row of rows) checkParts(row.amount, before.get(row.id)!.splits)
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, rows)
      const now = await tx.transaction.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: { id: true, visibility: true, splits: { select: { amount: true, categoryId: true }, orderBy: { position: 'asc' } } } })
      const looks = new Map(now.map((r) => [r.id, before.get(r.id)!.visibility ? r.visibility : signOf(r.splits)]))
      const untouched = rows.filter((r) => looks.get(r.id) === before.get(r.id)!.after)
      if (!untouched.length) throw new AppError('too-late-to-undo')
      if (undo.ruleId) await tx.rule.deleteMany({ where: { id: undo.ruleId, userId: viewer.userId } })
      // A rule forgotten since stays forgotten, and one the viewer may not know of is nothing to them.
      const wanted = undo.rows.flatMap((r) => r.splits.flatMap((s) => s.ruleId ?? []))
      const known = await tx.rule.findMany({ where: { id: { in: wanted }, ...rulesFor(viewer) }, select: { id: true } })
      const ruleIds = new Set(known.map((r) => r.id))
      for (const row of untouched) {
        const { visibility, splits } = before.get(row.id)!
        if (visibility) {
          if (row.account.ownerId !== viewer.userId) continue
          await tx.transaction.update({ where: { id: row.id }, data: { visibility } })
          if (visibility !== 'SHARED') await this.keepRulesPrivate(tx, viewer, [row])
        } else await this.replaceSplits(tx, row.id, splits.map((s) => ({ ...s, ruleId: s.ruleId && ruleIds.has(s.ruleId) ? s.ruleId : null })))
      }
    })
  }

  /** The answer to "Was this charged twice?". Null asks again. */
  async answerDouble(viewer: Viewer, id: string, answer: 'FINE' | 'CLAIMED' | null): Promise<void> {
    const [row] = await this.reader.known(viewer, [id])
    await this.prisma.transaction.update({ where: { id: row!.id }, data: { doubleAnswer: answer } })
  }
}
