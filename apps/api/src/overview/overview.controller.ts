import { Controller, Get, Param } from '@nestjs/common'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { MonthPipe } from '../common/zod.pipe.js'
import { OverviewService } from './overview.service.js'

@Controller('overview')
export class OverviewController {
  constructor(private readonly service: OverviewService) {}
  @Get(':month')
  get(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string) {
    return this.service.overview(viewer, month)
  }
}
