import { Body, Controller, HttpCode, Post, Put, Req, Res } from '@nestjs/common'
import { PASSWORD_MINIMUM, SETUP_STEPS } from '@rappen/core'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { remember } from '../auth/auth.controller.js'
import { Public } from '../auth/auth.guard.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { SetupService } from './setup.service.js'

const zName = z.string().trim().min(1).max(40)
const zEmail = z.string().trim().toLowerCase().max(200).pipe(z.email())
const zPassword = z.string().min(PASSWORD_MINIMUM).max(200)
const NewHousehold = z.object({ name: zName, email: zEmail, password: zPassword, partnerName: zName })
const Join = z.object({ code: z.string().max(40), email: zEmail, password: zPassword })
const Step = z.object({ step: z.enum(SETUP_STEPS).nullable() })

@Controller('setup')
export class SetupController {
  constructor(private readonly setup: SetupService) {}

  @Public()
  @HttpCode(204)
  @Post()
  async create(@Body(new ZodPipe(NewHousehold)) body: z.infer<typeof NewHousehold>, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.setup.create(body))
  }

  @Public()
  @HttpCode(204)
  @Post('join')
  async join(@Body(new ZodPipe(Join)) { code, email, password }: z.infer<typeof Join>, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.setup.join(code, email, password, request.ip ?? ''))
  }

  @Post('invite')
  invite(@CurrentViewer() viewer: Viewer) {
    return this.setup.invite(viewer)
  }

  @HttpCode(204)
  @Put('step')
  step(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Step)) { step }: z.infer<typeof Step>) {
    return this.setup.goTo(viewer, step)
  }
}
