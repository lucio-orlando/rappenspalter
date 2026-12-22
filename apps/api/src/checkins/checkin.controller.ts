import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common'
import { CHECK_IN_STEPS } from '@rappen/core'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { MonthPipe, zId, ZodPipe, zScore } from '../common/zod.pipe.js'
import { CheckInService } from './checkin.service.js'

const Step = z.object({ step: z.enum(CHECK_IN_STEPS) })
const Rate = z.object({ transactionId: zId, score: zScore })
const Goal = z.object({ goal: z.string().trim().min(1).max(160) })

@Controller('check-ins/:month')
export class CheckInController {
  constructor(private readonly service: CheckInService) {}
  @Get()
  get(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string) {
    return this.service.get(viewer, month)
  }
  @HttpCode(200)
  @Post('step')
  step(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string, @Body(new ZodPipe(Step)) body: z.infer<typeof Step>) {
    return this.service.goTo(viewer, month, body.step)
  }
  @HttpCode(204)
  @Post('ratings')
  rate(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string, @Body(new ZodPipe(Rate)) body: z.infer<typeof Rate>) {
    return this.service.rate(viewer, month, body.transactionId, body.score)
  }
  @HttpCode(200)
  @Post('finish-rating')
  finish(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string) {
    return this.service.finishRating(viewer, month)
  }
  @HttpCode(200)
  @Post('goal')
  goal(@CurrentViewer() viewer: Viewer, @Param('month', MonthPipe) month: string, @Body(new ZodPipe(Goal)) body: z.infer<typeof Goal>) {
    return this.service.setGoal(viewer, month, body.goal)
  }
}
