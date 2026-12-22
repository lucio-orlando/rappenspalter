import { Injectable } from '@nestjs/common'
import { hintFor, type ReviewDto, type ReviewGroupDto, sum } from '@rappen/core'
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
    const byKey = new Map(categories.map((c) => [c.key, c.id]))
    const flexible = categories.filter((c) => c.kind === 'FLEXIBLE').map((c) => c.id)
    const used = new Map<string, number>()
    const byMerchant = new Map<string, RowRecord[]>()
    for (const row of all) {
      if (row.merchantId) byMerchant.set(row.merchantId, [...(byMerchant.get(row.merchantId) ?? []), row])
      for (const s of row.splits) if (s.categoryId) used.set(s.categoryId, (used.get(s.categoryId) ?? 0) + 1)
    }
    const common = [...flexible].sort((a, b) => (used.get(b) ?? 0) - (used.get(a) ?? 0))

    // Only questions about rows this person can see on both sides.
    const visible = new Map(all.map((r) => [r.id, r]))
    const transfers = matches.unclear.flatMap(({ id, candidateIds }) => {
      const row = visible.get(id)
      const candidates = candidateIds.flatMap((c) => visible.get(c) ?? [])
      return row && candidates.length ? [{ row: toRowDto(row, viewer), candidates: candidates.map((c) => toRowDto(c, viewer)) }] : []
    })
    const inTransferQuestion = new Set(transfers.flatMap((t) => [t.row.id, ...t.candidates.map((c) => c.id)]))

    const groups = new Map<string, RowRecord[]>()
    for (const row of open) {
      if (inTransferQuestion.has(row.id)) continue
      const key = `${row.merchantId ?? row.id}|${row.amount > 0 ? 'in' : 'out'}`
      groups.set(key, [...(groups.get(key) ?? []), row])
    }
    return {
      transfers,
      groups: [...groups]
        .map(([key, rows]): ReviewGroupDto => {
          const first = rows[0]!
          const history = (byMerchant.get(first.merchantId ?? '') ?? []).flatMap((r) => r.splits.flatMap((s) => s.categoryId ?? []))
          const hint = hintFor(`${first.merchant?.name ?? ''} ${first.rawText}`)
          const income = byKey.get('income')!
          const strong = [...new Set([...history, ...(first.amount > 0 && !hint ? [income] : []), ...(hint ? [byKey.get(hint)!] : [])])]
          const likely = [...new Set([...strong, ...common])].slice(0, CHOICES)
          return {
            key,
            merchantId: first.merchantId,
            merchantName: first.merchant?.name ?? 'Unknown',
            rows: rows.map((r) => toRowDto(r, viewer)),
            total: sum(rows.map((r) => r.amount)),
            likely,
            confident: strong.length > 0,
            pastRows: (byMerchant.get(first.merchantId ?? '') ?? []).filter(
              (r) => r.kind === 'NORMAL' && r.splits.length === 1 && r.splits[0]!.categoryId !== null && r.splits[0]!.source !== 'MANUAL',
            ).length,
          }
        })
        .sort((a, b) => b.rows.length - a.rows.length || a.total - b.total || a.key.localeCompare(b.key)),
    }
  }

  async openCount(viewer: Viewer): Promise<number> {
    const { groups, transfers } = await this.queue(viewer)
    return transfers.length + sum(groups.map((g) => g.rows.length))
  }
}
