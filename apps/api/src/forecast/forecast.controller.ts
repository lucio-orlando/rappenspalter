import { Body, Controller, Get, HttpCode, Put } from '@nestjs/common'
import type { ForecastDto } from '@rappen/core'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zId, ZodPipe, zRappen } from '../common/zod.pipe.js'
import { ForecastService } from './forecast.service.js'

const zAmount = zRappen.min(0).nullable()
const Plan = z.object({
  people: z.array(z.object({ id: zId, salary: zAmount, payments: z.union([z.literal(12), z.literal(13)]) })).min(1).max(2),
  otherIncome: zAmount,
  spending: zAmount,
  balance: zRappen.nullable(),
})

@Controller('forecast')
export class ForecastController {
  constructor(private readonly service: ForecastService) {}

  @Get()
  get(@CurrentViewer() viewer: Viewer): Promise<ForecastDto> {
    return this.service.get(viewer)
  }

  @HttpCode(204)
  @Put()
  save(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Plan)) body: z.infer<typeof Plan>) {
    return this.service.save(viewer, body)
  }
}
