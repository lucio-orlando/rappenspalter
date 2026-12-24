import { Injectable } from '@nestjs/common'
import type { TagCandidatesDto, TagDto } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { Prisma } from '../generated/prisma/client.js'
import { HouseholdService } from '../household/household.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { toRowDto } from '../ledger/row.mapper.js'

const OFFERED_AT_ONCE = 500
const UNUSED = { count: 0, total: 0, firstDate: null, lastDate: null }

/** Names of both, like the categories. What one of them sees on a tag is made of the rows they can see. */
@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly household: HouseholdService,
  ) {}

  /** The latest first, the unused ones at the end. */
  async list(viewer: Viewer): Promise<TagDto[]> {
    const [tags, totals] = await Promise.all([
      this.prisma.tag.findMany({ where: { householdId: viewer.householdId }, select: { id: true, name: true } }),
      this.reader.tagTotals(viewer),
    ])
    return tags
      .map((tag) => ({ ...tag, ...(totals.get(tag.id) ?? UNUSED) }))
      .sort((a, b) => (b.lastDate ?? '').localeCompare(a.lastDate ?? '') || a.name.localeCompare(b.name))
  }

  /** What the two share on each tag in these days, the largest first. The same for both people. */
  async shared(viewer: Viewer, from: string, to: string): Promise<{ id: string; name: string; total: number }[]> {
    const totals = await this.reader.tagTotals(viewer, { from, to })
    const tags = await this.prisma.tag.findMany({ where: { householdId: viewer.householdId, id: { in: [...totals.keys()] } }, select: { id: true, name: true } })
    return tags.map((tag) => ({ ...tag, total: totals.get(tag.id)!.total })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
  }

  async create({ householdId }: Viewer, name: string): Promise<TagDto> {
    const tag = await this.unlessTaken(this.prisma.tag.create({ data: { householdId, name }, select: { id: true, name: true } }))
    return { ...tag, ...UNUSED }
  }

  async rename(id: string, name: string): Promise<void> {
    await this.unlessTaken(this.prisma.tag.update({ where: { id }, data: { name }, select: { id: true } }))
  }

  /** The rows stay. */
  async remove(id: string): Promise<void> {
    await this.prisma.tag.delete({ where: { id }, select: { id: true } })
  }

  async candidates(viewer: Viewer, id: string, { from, to }: { from: string; to: string }): Promise<TagCandidatesDto> {
    const [found, categories] = await Promise.all([
      this.reader.rows(viewer, { type: 'spending', from, to, withoutTagId: id, limit: OFFERED_AT_ONCE + 1 }),
      this.household.categories(viewer),
    ])
    const fixed = new Set(categories.filter((c) => c.kind === 'FIXED').map((c) => c.id))
    const rows = found.slice(0, OFFERED_AT_ONCE).map((r) => toRowDto(r, viewer))
    // Fixed costs would have come anyway.
    const suggested = rows.filter((r) => !r.splits.some((s) => fixed.has(s.categoryId ?? ''))).map((r) => r.id)
    return { rows, suggested, more: found.length > OFFERED_AT_ONCE }
  }

  /** All or nothing. A row the viewer cannot see is checked first, so that nothing else about the request tells them apart. */
  async setRows(viewer: Viewer, id: string, { add, remove }: { add: string[]; remove: string[] }): Promise<void> {
    if (!(await this.reader.canSee(viewer, [...add, ...remove]))) throw notFound()
    // The guard looked before this change had its turn, and the partner may have deleted the tag since.
    if (!(await this.prisma.tag.count({ where: { id, householdId: viewer.householdId } }))) throw notFound()
    const wanted = [...new Set(add)]
    // Only spending, so that a tag always adds up.
    if ((await this.reader.rows(viewer, { ids: wanted, type: 'spending' })).length !== wanted.length) throw new AppError('invalid')
    await this.prisma.$transaction([
      this.prisma.transactionTag.deleteMany({ where: { tagId: id, transactionId: { in: remove } } }),
      this.prisma.transactionTag.createMany({ data: wanted.map((transactionId) => ({ transactionId, tagId: id })), skipDuplicates: true }),
    ])
  }

  /** The database decides, so that two people adding the same name at once cannot both win. */
  private async unlessTaken<T>(work: Promise<T>): Promise<T> {
    try {
      return await work
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError('name-taken')
      throw error
    }
  }
}
