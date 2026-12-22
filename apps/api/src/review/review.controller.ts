import { Controller, Get } from '@nestjs/common'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ReviewService } from './review.service.js'

@Controller('review')
export class ReviewController {
  constructor(private readonly service: ReviewService) {}
  @Get()
  get(@CurrentViewer() viewer: Viewer) {
    return this.service.queue(viewer)
  }
}
