import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zDate, zKey, ZodPipe, zScore } from '../common/zod.pipe.js'
import { BillsService } from './bills.service.js'

const Decision = z.object({ key: zKey, decision: z.enum(['confirm', 'dismiss', 'reset']) })
const Worth = z.object({ key: zKey, score: zScore })
const ContractBody = z.object({
  name: z.string().trim().min(1).max(80),
  endDate: zDate,
  noticeValue: z.number().int().min(0).max(730),
  noticeUnit: z.enum(['days', 'months']),
  seriesKey: zKey.nullable(),
})
const Cancelled = z.object({ cancelled: z.boolean() })

@Controller('bills')
export class BillsController {
  constructor(private readonly service: BillsService) {}
  @Get()
  get(@CurrentViewer() viewer: Viewer) {
    return this.service.bills(viewer)
  }
  @HttpCode(204)
  @Post('decision')
  async decide(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Decision)) { key, decision }: z.infer<typeof Decision>) {
    await this.service.decide(viewer, key, decision === 'confirm' ? 'CONFIRMED' : decision === 'dismiss' ? 'DISMISSED' : null)
  }
  @HttpCode(204)
  @Post('worth')
  worth(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Worth)) body: z.infer<typeof Worth>) {
    return this.service.answerWorth(viewer, body.key, body.score)
  }
  @HttpCode(204)
  @Post('contracts')
  add(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(ContractBody)) body: z.infer<typeof ContractBody>) {
    return this.service.addContract(viewer, body)
  }
  @UseGuards(Exists('contract'))
  @HttpCode(204)
  @Put('contracts/:id')
  change(@CurrentViewer() viewer: Viewer, @Param('id') id: string, @Body(new ZodPipe(ContractBody)) body: z.infer<typeof ContractBody>) {
    return this.service.changeContract(viewer, id, body)
  }
  @UseGuards(Exists('contract'))
  @HttpCode(204)
  @Post('contracts/:id/cancelled')
  cancelled(@Param('id') id: string, @Body(new ZodPipe(Cancelled)) body: z.infer<typeof Cancelled>) {
    return this.service.setCancelled(id, body.cancelled)
  }
  @UseGuards(Exists('contract'))
  @HttpCode(204)
  @Delete('contracts/:id')
  remove(@Param('id') id: string) {
    return this.service.deleteContract(id)
  }
}
