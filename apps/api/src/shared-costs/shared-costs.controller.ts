import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common'
import type { SharedCostsDto } from '@rappen/core'
import { z } from 'zod'
import { Exists } from '../common/exists.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { zDate, zId, ZodPipe, zRappen } from '../common/zod.pipe.js'
import { SharedCostsService } from './shared-costs.service.js'

const Rule = z.object({ way: z.enum(['half', 'salary']), from: zDate, eachOwn: z.array(zId).max(200).optional() })
const EachOwn = z.object({ ids: z.array(zId).max(200) })
const Settled = z.object({ amount: zRappen.min(1), byMe: z.boolean(), date: zDate, balance: zRappen.optional() })

@Controller('shared-costs')
export class SharedCostsController {
  constructor(private readonly shared: SharedCostsService) {}

  @Get()
  get(@CurrentViewer() viewer: Viewer): Promise<SharedCostsDto> {
    return this.shared.get(viewer)
  }

  @HttpCode(204)
  @Put('rule')
  choose(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Rule)) body: z.infer<typeof Rule>) {
    return this.shared.choose(viewer, body)
  }

  @HttpCode(204)
  @Put('each-own')
  eachOwn(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(EachOwn)) { ids }: z.infer<typeof EachOwn>) {
    return this.shared.changeEachOwn(viewer, ids)
  }

  @HttpCode(204)
  @Delete('rule')
  switchOff(@CurrentViewer() viewer: Viewer) {
    return this.shared.switchOff(viewer)
  }

  /** Takes back that sharing began. The body is what was chosen then. */
  @HttpCode(204)
  @Post('rule/undo')
  undoFirst(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Rule)) body: z.infer<typeof Rule>) {
    return this.shared.undoFirst(viewer, body)
  }

  @HttpCode(200)
  @Post('settled')
  settle(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Settled)) body: z.infer<typeof Settled>) {
    return this.shared.settle(viewer, body)
  }

  @UseGuards(Exists('settlement'))
  @HttpCode(204)
  @Delete('settled/:id')
  unsettle(@CurrentViewer() viewer: Viewer, @Param('id') id: string) {
    return this.shared.unsettle(viewer, id)
  }
}
