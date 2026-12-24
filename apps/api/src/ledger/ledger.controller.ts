import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, Res, UseGuards } from '@nestjs/common'
import { type CategoryDto, isIncomePart, isSpentPart, LARGEST_AMOUNT, type RowDto, type RowsDto, type SortAgainDto } from '@rappen/core'
import type { Response } from 'express'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zDate, zId, zPeriod, zRappen, ZodPipe } from '../common/zod.pipe.js'
import { HouseholdService } from '../household/household.service.js'
import { SharedCostsService } from '../shared-costs/shared-costs.service.js'
import { LedgerReader, type RowFilter } from './ledger.reader.js'
import { LedgerWriter } from './ledger.writer.js'
import { toRowDto } from './row.mapper.js'
import { SortAgain } from './sort-again.js'
import { TransferMarks } from './transfer-marks.js'
import { toCsv } from './rows.csv.js'

const PAGE = 100
const Double = z.object({ answer: z.enum(['fine', 'claimed']).nullable() })
const DOUBLE_ANSWERS = { fine: 'FINE', claimed: 'CLAIMED' } as const
const zSize = z.coerce.number().int().min(0).max(LARGEST_AMOUNT)
const Filter = z.object({
  month: zPeriod.optional(),
  category: z.union([zId, z.literal('none')]).optional(),
  merchant: zId.optional(),
  tag: zId.optional(),
  q: z.string().trim().max(100).optional(),
  type: z.enum(['spending', 'income']).optional(),
  from: zDate.optional(),
  to: zDate.optional(),
  min: zSize.optional(),
  max: zSize.optional(),
  account: z.union([zId, z.literal('partner')]).optional(),
  sort: z.literal('amount').optional(),
  page: z.coerce.number().int().min(0).max(1000).default(0),
})
const toFilter = (f: z.infer<typeof Filter>): RowFilter => ({
  ...(f.month ? { period: f.month } : {}),
  ...(f.category ? { categoryId: f.category } : {}),
  ...(f.merchant ? { merchantId: f.merchant } : {}),
  ...(f.tag ? { tagId: f.tag } : {}),
  ...(f.q ? { text: f.q } : {}),
  ...(f.type ? { type: f.type } : {}),
  ...(f.from ? { from: f.from } : {}),
  ...(f.to ? { to: f.to } : {}),
  ...(f.min === undefined ? {} : { min: f.min }),
  ...(f.max === undefined ? {} : { max: f.max }),
  ...(f.account ? { accountId: f.account } : {}),
  ...(f.sort ? { largest: true } : {}),
})

/** The same question as `wantedParts` in the reader, for rows that are already here. */
function isWanted({ category, type }: z.infer<typeof Filter>, categories: readonly CategoryDto[]) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return (part: RowDto['splits'][number]) => {
    const own = byId.get(part.categoryId ?? '')
    if (category && (category === 'none' ? own : own?.id !== category && own?.parentId !== category)) return false
    if (type === 'spending') return isSpentPart(part, byId)
    if (type === 'income') return isIncomePart(part, byId)
    return true
  }
}
const zIds = z.array(zId).min(1).max(500)
const PAID_FOR = { both: 'BOTH', owner: 'OWNER', partner: 'PARTNER' } as const
const SetPaidFor = z.object({ ids: zIds, paidFor: z.enum(['both', 'owner', 'partner']).nullable() })
const zVisibility = z.enum(['SHARED', 'TOTAL_ONLY', 'HIDDEN'])
const zRange = z.object({ min: zRappen.nullable(), max: zRappen.nullable() }).refine(({ min, max }) => min === null || max === null || min <= max)
const SetCategory = z.object({
  ids: zIds,
  categoryId: zId,
  scope: z.enum(['one', 'always']),
  range: zRange.optional(),
  apart: z.array(z.object({ id: zId, categoryId: zId })).max(500).optional(),
  // One answer for each row.
}).refine(({ ids, apart = [] }) => new Set([...ids, ...apart.map((a) => a.id)]).size === new Set(ids).size + apart.length)
const SetSplits = z.array(z.object({ amount: zRappen, categoryId: zId })).min(1).max(20)
const SetVisibility = z.object({ ids: zIds, visibility: zVisibility })
const zMove = z.object({ from: zId.nullable(), source: z.enum(['SHOP', 'NONE']), to: zId, ids: z.array(zId).min(1) })
  // Only a row without a category is unsorted.
  .refine(({ from, source }) => (from === null) === (source === 'NONE'))
const zPart = z.object({ amount: zRappen, categoryId: zId.nullable(), source: z.enum(['MANUAL', 'RULE_RANGE', 'RULE', 'SHOP', 'NONE']), ruleId: zId.nullish() })
const Undo = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('rows'),
    ruleId: zId.nullable(),
    rows: z.array(z.object({ id: zId, visibility: zVisibility.nullable(), splits: z.array(zPart).min(1).max(20), after: z.string().max(2000) })).min(1).max(5000),
  }),
  // As many as the size of a request allows. None, when the partner was faster and nothing was left to sort.
  z.object({ kind: z.literal('moves'), moves: z.array(zMove).max(2000) }),
])
const Affected = z.object({ categoryId: zId, min: z.coerce.number().int().optional(), max: z.coerce.number().int().optional() })
const MarkTransfer = z.object({ ids: zIds, paysCard: z.boolean().default(false) })
const NotTransfer = z.object({ ids: zIds, askAgain: z.boolean().default(false) })
const Peer = z.object({ peerId: zId })

@Controller('transactions')
export class LedgerController {
  constructor(
    private readonly reader: LedgerReader,
    private readonly writer: LedgerWriter,
    private readonly household: HouseholdService,
    private readonly sorting: SortAgain,
    private readonly transfers: TransferMarks,
    private readonly shared: SharedCostsService,
  ) {}

  @Get()
  async list(@CurrentViewer() viewer: Viewer, @Query(new ZodPipe(Filter)) f: z.infer<typeof Filter>): Promise<RowsDto> {
    const filter = toFilter(f)
    const [rows, totals, parts] = await Promise.all([
      this.reader.rows(viewer, { ...filter, limit: PAGE + 1, offset: f.page * PAGE }),
      this.reader.totals(viewer, filter),
      this.reader.parts(viewer, filter),
    ])
    return { rows: rows.slice(0, PAGE).map((r) => toRowDto(r, viewer)), more: rows.length > PAGE, ...totals, parts }
  }

  /** The same rows as the list, all of them, as a file. */
  @Get('export')
  async export(@CurrentViewer() viewer: Viewer, @Query(new ZodPipe(Filter)) f: z.infer<typeof Filter>, @Res() response: Response) {
    const [rows, categories] = await Promise.all([this.reader.rows(viewer, toFilter(f)), this.household.categories(viewer)])
    response.attachment(`rows-${f.month ?? 'all'}.csv`).type('text/csv; charset=utf-8')
    // Of a split purchase, only the parts the filter is about, so that the file adds up to the total on the screen.
    const wanted = isWanted(f, categories)
    const inOrder = f.sort ? rows : rows.reverse()
    const parts = inOrder.map((r) => toRowDto(r, viewer)).map((r) => (f.category || f.type ? { ...r, splits: r.splits.filter(wanted) } : r))
    response.send(toCsv(parts, categories, viewer.language))
  }

  @Get('sort-again')
  toSortAgain(@CurrentViewer() viewer: Viewer): Promise<SortAgainDto> {
    return this.sorting.summary(viewer)
  }

  @HttpCode(200)
  @Post('sort-again')
  sortAgain(@CurrentViewer() viewer: Viewer) {
    return this.sorting.sort(viewer)
  }

  @HttpCode(200)
  @Post('category')
  setCategory(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(SetCategory)) body: z.infer<typeof SetCategory>) {
    return this.writer.setCategory(viewer, body)
  }

  @HttpCode(200)
  @Post('visibility')
  setVisibility(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(SetVisibility)) body: z.infer<typeof SetVisibility>) {
    return this.writer.setVisibility(viewer, body.ids, body.visibility)
  }

  @HttpCode(204)
  @Post('paid-for')
  setPaidFor(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(SetPaidFor)) { ids, paidFor }: z.infer<typeof SetPaidFor>) {
    return this.shared.setPaidFor(viewer, ids, paidFor && PAID_FOR[paidFor])
  }

  @HttpCode(204)
  @Post('undo')
  undo(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Undo)) body: z.infer<typeof Undo>) {
    return body.kind === 'moves' ? this.sorting.takeBack(viewer, body.moves) : this.writer.restore(viewer, body)
  }

  @HttpCode(204)
  @Post('transfer')
  markTransfer(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(MarkTransfer)) body: z.infer<typeof MarkTransfer>) {
    return this.transfers.mark(viewer, body.ids, body.paysCard)
  }

  @HttpCode(204)
  @Post('not-transfer')
  notTransfer(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(NotTransfer)) body: z.infer<typeof NotTransfer>) {
    return this.transfers.unmark(viewer, body.ids, body.askAgain)
  }

  @UseGuards(Exists('transaction'))
  @Get(':id')
  async one(@CurrentViewer() viewer: Viewer, @Param('id') id: string): Promise<RowDto> {
    const [row] = await this.reader.rows(viewer, { ids: [id] })
    return toRowDto(row!, viewer)
  }

  @UseGuards(Exists('transaction'))
  @Get(':id/affected')
  async affected(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Query(new ZodPipe(Affected)) q: z.infer<typeof Affected>) {
    const range = q.min === undefined && q.max === undefined ? undefined : { min: q.min ?? null, max: q.max ?? null }
    return { count: await this.writer.countAffected(viewer, id, q.categoryId, range) }
  }

  @UseGuards(Exists('transaction'))
  @Put(':id/splits')
  setSplits(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(SetSplits)) body: z.infer<typeof SetSplits>) {
    return this.writer.setSplits(viewer, id, body)
  }

  @UseGuards(Exists('transaction'))
  @HttpCode(204)
  @Post(':id/double')
  double(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(Double)) { answer }: z.infer<typeof Double>) {
    return this.writer.answerDouble(viewer, id, answer && DOUBLE_ANSWERS[answer])
  }

  @UseGuards(Exists('transaction'))
  @HttpCode(204)
  @Post(':id/peer')
  link(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(Peer)) body: z.infer<typeof Peer>) {
    return this.transfers.link(viewer, id, body.peerId)
  }
}
