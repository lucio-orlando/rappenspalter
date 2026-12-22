import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zId, zKey, zMonth, ZodPipe } from '../common/zod.pipe.js'
import { SavingsService } from './savings.service.js'

const ExperimentBody = z.object({
  title: z.string().trim().min(1).max(100),
  categoryId: zId,
  watchedCategoryIds: z.array(zId).max(5),
  suggestionKey: zKey.nullable(),
})
const Exclude = z.object({ month: zMonth, excluded: z.boolean() })
const Decline = z.object({ key: zKey })

@Controller('savings')
export class SavingsController {
  constructor(private readonly service: SavingsService) {}
  @Get()
  get(@CurrentViewer() viewer: Viewer) {
    return this.service.savings(viewer)
  }
  @HttpCode(204)
  @Post('experiments')
  start(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(ExperimentBody)) body: z.infer<typeof ExperimentBody>) {
    return this.service.start(viewer, body)
  }
  @UseGuards(Exists('experiment'))
  @HttpCode(204)
  @Post('experiments/:id/stop')
  stop(@Param('id') id: string) {
    return this.service.stop(id)
  }
  @UseGuards(Exists('experiment'))
  @HttpCode(204)
  @Post('experiments/:id/exclude')
  exclude(@Param('id') id: string, @Body(new ZodPipe(Exclude)) body: z.infer<typeof Exclude>) {
    return this.service.excludeMonth(id, body.month, body.excluded)
  }
  @HttpCode(204)
  @Post('decline')
  decline(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Decline)) body: z.infer<typeof Decline>) {
    return this.service.decline(viewer, body.key)
  }
}
