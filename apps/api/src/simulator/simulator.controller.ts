import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zKey, ZodPipe, zRappen } from '../common/zod.pipe.js'
import { SimulatorService } from './simulator.service.js'

const label = z.string().trim().max(60)
const Scenario = z.object({
  name: z.string().trim().min(1).max(60),
  startBalance: zRappen,
  changes: z
    .array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('net-income'), sourceId: zKey, amount: zRappen.min(0) }),
        z.object({ type: z.literal('replace-bill'), billId: zKey, amount: zRappen.min(0) }),
        z.object({ type: z.literal('scale-category'), categoryId: zKey, percent: z.number().int().min(0).max(300) }),
        z.object({ type: z.literal('add-monthly'), label, amount: zRappen }),
        z.object({ type: z.literal('add-once'), label, amount: zRappen, monthIndex: z.number().int().min(0).max(11) }),
      ]),
    )
    .max(30),
})

@Controller('simulator')
export class SimulatorController {
  constructor(private readonly service: SimulatorService) {}
  @Get()
  get(@CurrentViewer() viewer: Viewer) {
    return this.service.simulator(viewer)
  }
  @Post('scenarios')
  create(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Scenario)) body: z.infer<typeof Scenario>) {
    return this.service.create(viewer, body)
  }
  @UseGuards(Exists('scenario'))
  @Put('scenarios/:id')
  update(@Param('id') id: string, @Body(new ZodPipe(Scenario)) body: z.infer<typeof Scenario>) {
    return this.service.update(id, body)
  }
  @UseGuards(Exists('scenario'))
  @HttpCode(204)
  @Delete('scenarios/:id')
  remove(@Param('id') id: string) {
    return this.service.delete(id)
  }
}
