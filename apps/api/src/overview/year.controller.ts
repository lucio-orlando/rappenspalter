import { Controller, Get, Param } from '@nestjs/common'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { YearService } from './year.service.js'

@Controller('years')
export class YearController {
  constructor(private readonly service: YearService) {}
  /** Anything that is not a year with a finished month is simply not there, so there is nothing to check first. */
  @Get(':year')
  get(@CurrentViewer() viewer: Viewer, @Param('year') year: string) {
    return this.service.year(viewer, year)
  }
}
