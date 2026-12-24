import { Injectable } from '@nestjs/common'
import {
  cardPayment, type ChangedDto, countsBetween, isBetween, lastFinishedMonth, monthOf, offeredId, type PlainDate, recognise, ruleMatches, RUN_MONTHS, runMonths, type SortAgainDto, sum, type UndoMovesDto, type WaitingRow,
} from '@rappen/core'
import { Clock } from '../common/clock.js'
import { notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { rulesFor, type Viewer } from '../common/viewer.js'
import type { Prisma } from '../generated/prisma/client.js'
import { CategoriesService } from '../household/categories.service.js'
import { LedgerReader } from './ledger.reader.js'
import { Relinker } from './relink.js'

type Moves = UndoMovesDto['moves']
const categorySelect = { id: true, key: true, parentId: true, hidden: true, position: true, kind: true, eachOwn: true, limit: true } satisfies Prisma.CategorySelect
type Category = Prisma.CategoryGetPayload<{ select: typeof categorySelect }>
interface Better { row: Awaited<ReturnType<LedgerReader['sortedByTheApp']>>[number]; to: string }
type MainOf = (id: string | null) => string | null
interface Place { categoryId: string | null; source: 'SHOP' | 'NONE' }

/** Two changes to the same rows wait for each other. Always in the same order, so they cannot block each other. */
export async function lockRows(tx: Tx, ids: string[]): Promise<void> {
  await tx.$queryRaw`select id from "Transaction" where id = any(${ids}::text[]) order by id for update`
}

/** One statement for all of them, because there can be thousands. It takes only rows that are still where they are thought to be, and says which. */
async function moveRows(tx: Tx, ids: string[], from: Place, to: Place): Promise<string[]> {
  const moved = await tx.$queryRaw<{ id: string }[]>`
    update "Split" set "categoryId" = ${to.categoryId}, source = ${to.source}::"SplitSource"
    where "transactionId" = any(${ids}::text[]) and "categoryId" is not distinct from ${from.categoryId} and source = ${from.source}::"SplitSource"
    returning "transactionId" as id`
  return moved.map((r) => r.id)
}

/** Rows from before are sorted with what the catalogue knows today, when somebody asks for it. What a person chose or taught stays. */
@Injectable()
export class SortAgain {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly relinker: Relinker,
    private readonly categories: CategoriesService,
    private readonly clock: Clock,
  ) {}

  async summary(viewer: Viewer): Promise<SortAgainDto> {
    const { found, categories, mainOf } = await this.better(viewer)
    const byCategory = [...Map.groupBy(found, (f) => f.to)].map(([categoryId, own]) => ({ categoryId, rows: own.length }))
    const positions = new Map(categories.map((c) => [c.id, c.position]))
    // Limits, experiments and what is between the two are made of shared rows only.
    const moved = found.filter((f) => f.row.visibility === 'SHARED' && mainOf(f.row.categoryId) !== mainOf(f.to))
    const [changesBetween, watched] = moved.length ? await Promise.all([this.changesBetween(viewer, moved, categories, mainOf), this.watched(viewer, categories)]) : [false, []]
    return {
      rows: found.length,
      unsorted: found.filter((f) => f.row.categoryId === null).length,
      moves: byCategory.sort((a, b) => b.rows - a.rows || positions.get(a.categoryId)! - positions.get(b.categoryId)!),
      changesBetween,
      leaves: watched.filter((id) => moved.some((f) => mainOf(f.row.categoryId) === id)),
    }
  }

  /** Shared rows since that day that wait for another main category. The same for both people. */
  async waiting(viewer: Viewer, since: PlainDate): Promise<WaitingRow[]> {
    const { found, mainOf } = await this.better(viewer, since)
    return found.map(({ row, to }) => ({ month: monthOf(row.date), from: mainOf(row.categoryId), to: mainOf(to)! })).filter((w) => w.from !== w.to)
  }

  async sort(viewer: Viewer): Promise<ChangedDto> {
    const { moves } = await this.look(viewer)
    // Only what really moved, or the Undo would take back what the partner sorted at the same time.
    const moved = await this.prisma.$transaction(async (tx) => {
      await lockRows(tx, moves.flatMap((m) => m.ids))
      const done: Moves = []
      for (const { ids, from, source, to } of moves) {
        const own = await moveRows(tx, ids, { categoryId: from, source }, { categoryId: to, source: 'SHOP' })
        if (own.length) done.push({ from, source, to, ids: own })
      }
      return done
    })
    return { changed: count(moved), undo: { kind: 'moves', moves: moved } }
  }

  /** Rows that somebody changed since, or that are gone or private now, stay as they are. */
  async takeBack(viewer: Viewer, moves: Moves): Promise<void> {
    if (!moves.length) return
    await this.categories.check(viewer, moves.flatMap((m) => [m.from, m.to]))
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

  private async look(viewer: Viewer): Promise<{ moves: Moves }> {
    const { found } = await this.better(viewer)
    const moves = Map.groupBy(found, ({ row, to }) => `${row.categoryId} ${row.source} ${to}`)
    return { moves: [...moves.values()].map((own) => ({ from: own[0]!.row.categoryId, source: own[0]!.row.source, to: own[0]!.to, ids: own.map((f) => f.row.id) })) }
  }

  /** The rows with a better place, and that place. */
  private async better(viewer: Viewer, sharedSince?: PlainDate): Promise<{ found: Better[]; categories: Category[]; mainOf: MainOf }> {
    const { householdId } = viewer
    const [rows, categories, rules] = await Promise.all([
      this.reader.sortedByTheApp(viewer, sharedSince),
      this.prisma.category.findMany({ where: { householdId }, select: categorySelect }),
      this.prisma.rule.findMany({ where: rulesFor(viewer), select: { id: true, merchantId: true, categoryId: true, minAmount: true, maxAmount: true, isPrivate: true, category: { select: { kind: true } } } }),
    ])
    const hidden = new Set(categories.filter((c) => c.hidden).map((c) => c.id))
    const offered = new Map(categories.filter((c) => !c.hidden && !hidden.has(c.parentId ?? '')).map((c) => [c.key, c.id]))
    const mains = new Map(categories.map((c) => [c.id, c.parentId ?? c.id]))
    const mainOf: MainOf = (id) => (id === null ? null : mains.get(id)!)
    const rulesOf = Map.groupBy(rules.map((r) => ({ ...r, isIncome: r.category.kind === 'INCOME' })), (r) => r.merchantId)
    const found = rows.flatMap((row): Better[] => {
      const { rawText: text, amount, merchantId, account, visibility, categoryId: from } = row
      // On a shared row a private rule must not count: the partner would get another number, and learn of the rule.
      if (rulesOf.get(merchantId ?? '')?.some((r) => (visibility !== 'SHARED' || !r.isPrivate) && ruleMatches(r, merchantId, amount))) return []
      const recognised = recognise(text, amount)
      const to = offeredId(recognised?.trust === 'sure' ? recognised.category : null, offered)
      if (!to || cardPayment({ text, amount, onCard: account.kind === 'CARD' })) return []
      // Within a category only from the category itself to a part of it: everything else would say less than now.
      const isBetter = from === null || mainOf(from) !== mainOf(to) || (from === mainOf(to) && from !== to)
      return isBetter ? [{ row, to }] : []
    })
    if (!found.length) return { found, categories, mainOf }
    // Review asks about these: they may only have changed the account.
    const { links, unclear } = await this.relinker.matches(this.prisma, householdId)
    const asked = new Set([...links.flatMap((l) => [l.outId, l.inId]), ...unclear.flatMap((u) => [u.id, ...u.candidateIds])])
    return { found: found.filter((f) => !asked.has(f.row.id)), categories, mainOf }
  }

  private async changesBetween({ householdId }: Viewer, moved: Better[], categories: Category[], mainOf: MainOf): Promise<boolean> {
    const [sharing, people] = await Promise.all([
      this.prisma.shareRule.findFirst({ where: { householdId }, orderBy: { from: 'asc' }, select: { from: true } }),
      this.prisma.user.count({ where: { householdId } }),
    ])
    if (!sharing || people < 2) return false
    const byId = new Map(categories.map((c) => [c.id, c]))
    return moved.some(({ row: { date, amount, account, visibility, paidFor, categoryId }, to }) => {
      const [before, after] = [categoryId, to].map((place) => countsBetween({ categoryId: mainOf(place), amount }, paidFor, byId))
      return isBetween({ visibility, ownerId: account.ownerId, date }, sharing.from) && before !== after
    })
  }

  /** Main categories with a limit or a running experiment. */
  private async watched(viewer: Viewer, categories: Category[]): Promise<string[]> {
    const [experiments, months, lastImport] = await Promise.all([
      this.prisma.experiment.findMany({ where: { householdId: viewer.householdId, status: 'RUNNING' }, select: { categoryId: true, startMonth: true, excludedMonths: true } }),
      this.reader.sharedMonths(viewer),
      this.reader.lastImport(viewer),
    ])
    const last = lastFinishedMonth(months.at(-1)!, this.clock.today(), lastImport)
    const known = new Set(months)
    const running = new Set(experiments.filter((e) => runMonths(e.startMonth!, e.excludedMonths, last, known).length < RUN_MONTHS).map((e) => e.categoryId))
    return categories.filter((c) => running.has(c.id) || (c.limit !== null && !c.hidden)).map((c) => c.id)
  }
}

const count = (moves: Moves) => sum(moves.map((m) => m.ids.length))
