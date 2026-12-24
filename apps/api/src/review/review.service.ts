import { Injectable } from '@nestjs/common'
import { type CategoryDto, cleanMerchant, offeredId, type ReviewDto, type ReviewGroupDto, shopName, sum, type TransferMatches, type TransferQuestionDto } from '@rappen/core'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService } from '../household/household.service.js'
import { LedgerReader, type RowRecord } from '../ledger/ledger.reader.js'
import { Relinker } from '../ledger/relink.js'
import { toRowDto } from '../ledger/row.mapper.js'

const CHOICES = 6

@Injectable()
export class ReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly household: HouseholdService,
    private readonly relinker: Relinker,
  ) {}

  async queue(viewer: Viewer): Promise<ReviewDto> {
    const [open, all, categories, matches] = await Promise.all([
      this.reader.rows(viewer, { needsLook: true }),
      this.reader.rows(viewer),
      this.household.categories(viewer),
      this.relinker.matches(this.prisma, viewer.householdId),
    ])
    const transfers = transferQuestions(viewer, all, matches.unclear)
    const asked = new Set(transfers.flatMap((t) => [t.row.id, ...t.candidates.map((c) => c.id)]))
    return { transfers, groups: groupByShop(viewer, open.filter((r) => !asked.has(r.id)), all, categories) }
  }

  async openCount(viewer: Viewer): Promise<number> {
    const { groups, transfers } = await this.queue(viewer)
    return transfers.length + sum(groups.map((g) => g.rows.length))
  }
}

/** Only questions about rows this person can see on both sides. */
function transferQuestions(viewer: Viewer, all: RowRecord[], unclear: TransferMatches['unclear']): TransferQuestionDto[] {
  const visible = new Map(all.map((r) => [r.id, r]))
  return unclear.flatMap(({ id, candidateIds }) => {
    const row = visible.get(id)
    const candidates = candidateIds.flatMap((c) => visible.get(c) ?? [])
    return row && candidates.length ? [{ row: toRowDto(row, viewer), candidates: candidates.map((c) => toRowDto(c, viewer)) }] : []
  })
}

/** One decision per shop, the largest groups first. Income and spending of one shop are two decisions. */
function groupByShop(viewer: Viewer, open: RowRecord[], all: RowRecord[], categories: CategoryDto[]): ReviewGroupDto[] {
  const byMerchant = Map.groupBy(all, (r) => r.merchantId)
  const hidden = new Set(categories.filter((c) => c.hidden).map((c) => c.id))
  const offered = categories.filter((c) => !c.hidden && !hidden.has(c.parentId ?? ''))
  const offeredIds = new Set(offered.map((c) => c.id))
  const idOf = new Map(offered.map((c) => [c.key, c.id]))
  const common = mostUsed(all, offered.filter((c) => c.kind === 'FLEXIBLE' && !c.parentId).map((c) => c.id))
  return [...Map.groupBy(open, (r) => `${r.merchantId ?? r.id}|${r.amount > 0 ? 'in' : 'out'}`)]
    .map(([key, rows]): ReviewGroupDto => {
      const first = rows[0]!
      const past = first.merchantId ? (byMerchant.get(first.merchantId) ?? []) : []
      const { category, proposal } = cleanMerchant(first.rawText, first.amount)
      // Best evidence first: this shop before, what the catalogue says or supposes, money that came in.
      const evidence = [
        ...past.flatMap((r) => r.splits.map((s) => s.categoryId)),
        offeredId(category ?? proposal, idOf),
        first.amount > 0 ? idOf.get('income') : null,
      ].filter((id) => id != null && offeredIds.has(id)) as string[]
      return {
        key,
        merchantId: first.merchantId,
        merchantName: shopName(first.merchant?.name ?? 'Unknown', viewer.language),
        rows: rows.map((r) => toRowDto(r, viewer)),
        total: sum(rows.map((r) => r.amount)),
        likely: [...new Set([...evidence, ...common])].slice(0, CHOICES),
        confident: evidence.length > 0,
        pastRows: past.filter((r) => r.kind === 'NORMAL' && r.splits.length === 1 && r.splits[0]!.categoryId !== null && r.splits[0]!.source !== 'MANUAL').length,
      }
    })
    .sort((a, b) => b.rows.length - a.rows.length || a.total - b.total || a.key.localeCompare(b.key))
}

function mostUsed(rows: RowRecord[], categoryIds: string[]): string[] {
  const used = new Map<string | null, number>()
  for (const { categoryId } of rows.flatMap((r) => r.splits)) used.set(categoryId, (used.get(categoryId) ?? 0) + 1)
  return [...categoryIds].sort((a, b) => (used.get(b) ?? 0) - (used.get(a) ?? 0))
}
