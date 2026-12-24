import { Injectable } from '@nestjs/common'
import { cardPayment, type ChangedDto, offeredId, recognise, ruleMatches, type SortAgainDto, sum, type UndoDto } from '@rappen/core'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { rulesFor, type Viewer } from '../common/viewer.js'
import { LedgerReader } from './ledger.reader.js'
import { Relinker } from './relink.js'

type Moves = NonNullable<UndoDto['moves']>
interface Place { categoryId: string | null; source: 'SHOP' | 'NONE' }

/** One statement for all of them, because there can be thousands. It takes only rows that are still where they are thought to be. */
export async function moveRows(tx: Tx, ids: string[], from: Place, to: Place): Promise<void> {
  await tx.$executeRaw`
    update "Split" set "categoryId" = ${to.categoryId}, source = ${to.source}::"SplitSource"
    where "transactionId" = any(${ids}::text[]) and "categoryId" is not distinct from ${from.categoryId} and source = ${from.source}::"SplitSource"`
}

/** Rows from before are sorted with what the catalogue knows today, when somebody asks for it. What a person chose or taught stays. */
@Injectable()
export class SortAgain {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly relinker: Relinker,
  ) {}

  async summary(viewer: Viewer): Promise<SortAgainDto> {
    const { moves, positions } = await this.look(viewer)
    const byCategory = [...Map.groupBy(moves, (m) => m.to)].map(([categoryId, own]) => ({ categoryId, rows: count(own) }))
    return {
      rows: count(moves),
      unsorted: count(moves.filter((m) => m.from === null)),
      moves: byCategory.sort((a, b) => b.rows - a.rows || positions.get(a.categoryId)! - positions.get(b.categoryId)!),
    }
  }

  async sort(viewer: Viewer): Promise<ChangedDto> {
    const { moves } = await this.look(viewer)
    await this.prisma.$transaction(async (tx) => {
      for (const { ids, from, source, to } of moves) await moveRows(tx, ids, { categoryId: from, source }, { categoryId: to, source: 'SHOP' })
    })
    return { changed: count(moves), undo: { ruleId: null, rows: [], moves } }
  }

  private async look(viewer: Viewer): Promise<{ moves: Moves; positions: Map<string, number> }> {
    const { householdId } = viewer
    const [rows, categories, rules, transfers] = await Promise.all([
      this.reader.sortedByTheApp(viewer),
      this.prisma.category.findMany({ where: { householdId }, select: { id: true, key: true, parentId: true, hidden: true, position: true } }),
      this.prisma.rule.findMany({ where: rulesFor(viewer), select: { id: true, merchantId: true, categoryId: true, minAmount: true, maxAmount: true } }),
      this.relinker.matches(this.prisma, householdId),
    ])
    const hidden = new Set(categories.filter((c) => c.hidden).map((c) => c.id))
    const offered = new Map(categories.filter((c) => !c.hidden && !hidden.has(c.parentId ?? '')).map((c) => [c.key, c.id]))
    const mainOf = new Map(categories.map((c) => [c.id, c.parentId ?? c.id]))
    const rulesOf = Map.groupBy(rules, (r) => r.merchantId)
    // Review asks about these: they may only have changed the account.
    const asked = new Set([...transfers.links.flatMap((l) => [l.outId, l.inId]), ...transfers.unclear.flatMap((u) => [u.id, ...u.candidateIds])])

    const moves = new Map<string, Moves[number]>()
    for (const { id, rawText: text, amount, merchantId, account, categoryId: from, source } of rows) {
      if (asked.has(id) || rulesOf.get(merchantId ?? '')?.some((r) => ruleMatches(r, merchantId, amount))) continue
      const found = recognise(text, amount)
      const category = found?.trust === 'sure' ? found.category : null
      const to = offeredId(category, offered)
      if (!to || cardPayment({ text, amount, onCard: account.kind === 'CARD', category })) continue
      // Within a category only from the category itself to a part of it: everything else would say less than now.
      const isBetter = from === null || mainOf.get(from) !== mainOf.get(to) || (from === mainOf.get(to) && from !== to)
      if (!isBetter) continue
      const key = `${from} ${source} ${to}`
      const move = moves.get(key) ?? { from, source, to, ids: [] }
      move.ids.push(id)
      moves.set(key, move)
    }
    return { moves: [...moves.values()], positions: new Map(categories.map((c) => [c.id, c.position])) }
  }
}

const count = (moves: Moves) => sum(moves.map((m) => m.ids.length))
