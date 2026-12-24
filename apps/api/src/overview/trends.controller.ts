import { Controller, Get, Param, Query } from '@nestjs/common'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zId, ZodPipe } from '../common/zod.pipe.js'
import { TrendsService } from './trends.service.js'

const Period = z.object({ months: z.coerce.number().int().min(3).max(36).default(12) })

@Controller('trends')
export class TrendsController {
  constructor(private readonly service: TrendsService) {}

  @Get()
  all(@CurrentViewer() viewer: Viewer, @Query(new ZodPipe(Period)) { months }: z.infer<typeof Period>) {
    return this.service.all(viewer, months)
  }

  @Get(':id')
  one(@CurrentViewer() viewer: Viewer, @Param('id', new ZodPipe(zId)) id: string, @Query(new ZodPipe(Period)) { months }: z.infer<typeof Period>) {
    return this.service.one(viewer, id, months)
  }
}
