import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import type { GoalDto, GoalGoneDto } from '@rappen/core'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zMonth, ZodPipe, zRappen } from '../common/zod.pipe.js'
import { type GoalBody, GoalsService } from './goals.service.js'

const Goal = z.object({
  name: z.string().trim().min(1).max(60),
  amount: zRappen.min(1),
  saved: zRappen.min(0),
  month: zMonth,
  restore: z.literal(true).optional(),
})
const NewGoal = Goal.extend({ createdAt: z.iso.datetime().optional() })

@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}

  @Get()
  list(@CurrentViewer() viewer: Viewer): Promise<GoalDto[]> {
    return this.goals.list(viewer)
  }

  @HttpCode(204)
  @Post()
  create(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(NewGoal)) body: z.infer<typeof NewGoal>) {
    return this.goals.create(viewer, body as GoalBody)
  }

  @UseGuards(Exists('goal'))
  @HttpCode(204)
  @Put(':id')
  change(@Param('id') id: string, @Body(new ZodPipe(Goal)) body: z.infer<typeof Goal>) {
    return this.goals.change(id, body as GoalBody)
  }

  @UseGuards(Exists('goal'))
  @Delete(':id')
  remove(@Param('id') id: string): Promise<GoalGoneDto> {
    return this.goals.remove(id)
  }
}
