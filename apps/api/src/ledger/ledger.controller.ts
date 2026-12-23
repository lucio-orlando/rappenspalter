import { Body, Controller, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import type { RowDto } from '@rappen/core'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zId, zMonth, zRappen, ZodPipe } from '../common/zod.pipe.js'
import { LedgerReader } from './ledger.reader.js'
import { LedgerWriter } from './ledger.writer.js'
import { toRowDto } from './row.mapper.js'

const PAGE = 100
const Filter = z.object({
  month: zMonth.optional(),
  category: z.union([zId, z.literal('none')]).optional(),
  merchant: zId.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(0).max(1000).default(0),
})
const zIds = z.array(zId).min(1).max(500)
const zVisibility = z.enum(['SHARED', 'TOTAL_ONLY', 'HIDDEN'])
const zRange = z.object({ min: zRappen.nullable(), max: zRappen.nullable() }).refine(({ min, max }) => min === null || max === null || min <= max)
const SetCategory = z.object({ ids: zIds, categoryId: zId, scope: z.enum(['one', 'always']), range: zRange.optional() })
const SetSplits = z.array(z.object({ amount: zRappen, categoryId: zId })).min(1).max(20)
const SetVisibility = z.object({ ids: zIds, visibility: zVisibility })
const Undo = z.object({
  ruleId: zId.nullable(),
  rows: z
    .array(
      z.object({
        id: zId,
        visibility: zVisibility,
        splits: z
          .array(z.object({ amount: zRappen, categoryId: zId.nullable(), source: z.enum(['MANUAL', 'RULE_RANGE', 'RULE', 'SHOP', 'NONE']) }))
          .min(1)
          .max(20),
      }),
    )
    .min(1)
    .max(5000),
})
const Affected = z.object({ categoryId: zId, min: z.coerce.number().int().optional(), max: z.coerce.number().int().optional() })
const Ids = z.object({ ids: zIds })
const NotTransfer = z.object({ ids: zIds, askAgain: z.boolean().default(false) })
const Peer = z.object({ peerId: zId })

@Controller('transactions')
export class LedgerController {
  constructor(
    private readonly reader: LedgerReader,
    private readonly writer: LedgerWriter,
  ) {}

  @Get()
  async list(@CurrentViewer() viewer: Viewer, @Query(new ZodPipe(Filter)) f: z.infer<typeof Filter>): Promise<{ rows: RowDto[]; more: boolean }> {
    const rows = await this.reader.rows(viewer, {
      ...(f.month ? { month: f.month } : {}),
      ...(f.category ? { categoryId: f.category } : {}),
      ...(f.merchant ? { merchantId: f.merchant } : {}),
      ...(f.q ? { text: f.q } : {}),
      limit: PAGE + 1,
      offset: f.page * PAGE,
    })
    return { rows: rows.slice(0, PAGE).map((r) => toRowDto(r, viewer)), more: rows.length > PAGE }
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
  @Post('undo')
  undo(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Undo)) body: z.infer<typeof Undo>) {
    return this.writer.restore(viewer, body)
  }

  @HttpCode(204)
  @Post('transfer')
  markTransfer(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Ids)) body: z.infer<typeof Ids>) {
    return this.writer.markTransfer(viewer, body.ids)
  }

  @HttpCode(204)
  @Post('not-transfer')
  notTransfer(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(NotTransfer)) body: z.infer<typeof NotTransfer>) {
    return this.writer.notTransfer(viewer, body.ids, body.askAgain)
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
  @Post(':id/peer')
  link(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(Peer)) body: z.infer<typeof Peer>) {
    return this.writer.linkTransfer(viewer, id, body.peerId)
  }
}
