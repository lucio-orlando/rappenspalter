import { Body, Controller, Delete, HttpCode, Post, Put, Res } from '@nestjs/common'
import { PASSWORD_MINIMUM, SETUP_STEPS } from '@rappen/core'
import type { Response } from 'express'
import { z } from 'zod'
import { Proof } from '../auth/auth.controller.js'
import { CurrentSession, Public } from '../auth/auth.guard.js'
import { remember } from '../auth/cookies.js'
import type { SessionRow } from '../auth/sessions.js'
import { FromVisitor, type Visitor } from '../auth/visitor.js'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { SetupService } from './setup.service.js'

const zName = z.string().trim().min(1).max(40)
const zEmail = z.string().trim().toLowerCase().max(200).pipe(z.email())
const zPassword = z.string().min(PASSWORD_MINIMUM).max(200)
const NewHousehold = z.object({ name: zName, email: zEmail, password: zPassword, partnerName: zName, setupCode: z.string().max(200).default('') })
const Join = z.object({ code: z.string().max(40), email: zEmail, password: zPassword })
const Step = z.object({ step: z.enum(SETUP_STEPS).nullable() })

@Controller('setup')
export class SetupController {
  constructor(private readonly setup: SetupService) {}

  @Public()
  @HttpCode(204)
  @Post()
  async create(@Body(new ZodPipe(NewHousehold)) body: z.infer<typeof NewHousehold>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.setup.create(body, visitor))
  }

  @Public()
  @HttpCode(204)
  @Post('join')
  async join(@Body(new ZodPipe(Join)) { code, email, password }: z.infer<typeof Join>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.setup.join(code, email, password, visitor))
  }

  @Post('invite')
  invite(@CurrentViewer() viewer: Viewer, @CurrentSession() session: SessionRow, @Body(new ZodPipe(Proof)) proof: z.infer<typeof Proof>, @FromVisitor() visitor: Visitor) {
    return this.setup.invite(viewer, session, proof, visitor)
  }

  @HttpCode(204)
  @Delete('invite')
  withdraw(@CurrentViewer() viewer: Viewer, @FromVisitor() visitor: Visitor) {
    return this.setup.withdraw(viewer, visitor)
  }

  @HttpCode(204)
  @Put('step')
  step(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Step)) { step }: z.infer<typeof Step>) {
    return this.setup.goTo(viewer, step)
  }
}
