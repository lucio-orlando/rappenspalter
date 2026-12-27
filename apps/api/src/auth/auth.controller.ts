import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Res } from '@nestjs/common'
import { LANGUAGES, PASSWORD_MINIMUM } from '@rappen/core'
import type { Response } from 'express'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { CurrentSession, Halfway, Public } from './auth.guard.js'
import { AuthService } from './auth.service.js'
import { forget, remember, rememberBrowser, rememberHouse, tokenIn } from './cookies.js'
import { PasswordResets } from './password-reset.service.js'
import { SecondStep } from './second-step.service.js'
import { type SessionRow, Sessions } from './sessions.js'
import { FromVisitor, type Visitor } from './visitor.js'

const zPassword = z.string().min(1).max(200)
const zNewPassword = z.string().min(PASSWORD_MINIMUM).max(200)
const Login = z.object({ email: z.string().min(1).max(200), password: zPassword, stay: z.boolean().default(false) })
const NewPassword = z.object({ current: zPassword, next: zNewPassword, code: z.string().max(40).default('') })
const Speak = z.object({ language: z.enum(LANGUAGES.map(([code]) => code)) })
const Email = z.object({ email: z.string().max(200) })
const Reset = z.object({ token: z.string().max(100), password: zNewPassword })
const Code = z.object({ code: z.string().max(40) })
export const Proof = z.object({ password: z.string().max(200).default(''), code: z.string().max(40).default('') })

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: Sessions,
    private readonly secondStep: SecondStep,
    private readonly resets: PasswordResets,
  ) {}

  @Public()
  @Get('options')
  options() {
    return this.auth.options()
  }

  /** Asked before anything else, so that being signed out is an answer and not an error. */
  @Public()
  @Get('session')
  session(@FromVisitor() visitor: Visitor) {
    return this.auth.state(visitor.cookies)
  }

  @Public()
  @HttpCode(204)
  @Post('login')
  async login(@Body(new ZodPipe(Login)) body: z.infer<typeof Login>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.auth.login(body.email, body.password, body.stay, visitor))
  }

  /** The other half of a login: from the authenticator app, or one of the recovery codes. */
  @Halfway('code', true)
  @HttpCode(204)
  @Post('code')
  async code(@CurrentSession() session: SessionRow, @Body(new ZodPipe(Code)) { code }: z.infer<typeof Code>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.secondStep.enter(session, code, visitor))
  }

  @Halfway('second-step')
  @HttpCode(200)
  @Post('second-step/start')
  startSecondStep(@CurrentSession() session: SessionRow, @Body(new ZodPipe(Proof)) { password, code }: z.infer<typeof Proof>, @FromVisitor() visitor: Visitor) {
    return this.secondStep.start(session, password, code, visitor)
  }

  @Halfway('second-step')
  @HttpCode(200)
  @Post('second-step/confirm')
  async confirmSecondStep(@CurrentSession() session: SessionRow, @Body(new ZodPipe(Code)) { code }: z.infer<typeof Code>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    const { login, codes } = await this.secondStep.confirm(session, code, visitor)
    remember(response, login)
    return { codes }
  }

  @HttpCode(200)
  @Post('second-step/codes')
  async newCodes(@CurrentSession() session: SessionRow, @Body(new ZodPipe(Proof)) { password, code }: z.infer<typeof Proof>, @FromVisitor() visitor: Visitor) {
    return { codes: await this.secondStep.newCodes(session, password, code, visitor) }
  }

  @HttpCode(204)
  @Post('second-step/off')
  secondStepOff(@CurrentSession() session: SessionRow, @Body(new ZodPipe(Proof)) { password, code }: z.infer<typeof Proof>, @FromVisitor() visitor: Visitor) {
    return this.secondStep.off(session, password, code, visitor)
  }

  @Public()
  @HttpCode(204)
  @Post('forgot')
  forgot(@Body(new ZodPipe(Email)) { email }: z.infer<typeof Email>, @FromVisitor() visitor: Visitor) {
    return this.resets.ask(email, visitor)
  }

  @Public()
  @HttpCode(204)
  @Post('reset')
  async reset(@Body(new ZodPipe(Reset)) { token, password }: z.infer<typeof Reset>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    rememberBrowser(response, await this.resets.use(token, password, visitor))
  }

  @Public()
  @HttpCode(204)
  @Post('demo')
  async demo(@Body(new ZodPipe(Email)) { email }: z.infer<typeof Email>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    const { house, ...login } = await this.auth.demoLogin(email, visitor)
    remember(response, login)
    if (house) rememberHouse(response, house)
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@CurrentViewer() viewer: Viewer, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(viewer, visitor)
    forget(response)
  }

  /** For this browser only, after a time without activity. Logging out ends the sessions everywhere. */
  @Public()
  @HttpCode(204)
  @Post('leave')
  async leave(@FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    await this.auth.leave(visitor.cookies)
    forget(response)
  }

  /** Sent by the page when somebody touches it. Loading data does not count, a page does that alone. */
  @HttpCode(204)
  @Post('active')
  async active(@CurrentSession() session: SessionRow, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    if (session.stay) return
    await this.sessions.touch(session.id)
    remember(response, { token: tokenIn(visitor.cookies)!, stay: false })
  }

  @HttpCode(204)
  @Put('password')
  async changePassword(@CurrentSession() session: SessionRow, @Body(new ZodPipe(NewPassword)) { current, next, code }: z.infer<typeof NewPassword>, @FromVisitor() visitor: Visitor, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.auth.changePassword(session, current, next, code, visitor))
  }

  @HttpCode(204)
  @Put('language')
  speak(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Speak)) { language }: z.infer<typeof Speak>) {
    return this.auth.speak(viewer, language)
  }

  /** Where somebody is logged in, and what happened to their login. */
  @Get('safety')
  safety(@CurrentSession() session: SessionRow) {
    return this.auth.safety(session)
  }

  @HttpCode(204)
  @Delete('sessions/:id')
  endSession(@CurrentViewer() viewer: Viewer, @Param('id', ParseUUIDPipe) id: string, @FromVisitor() visitor: Visitor) {
    return this.auth.endSession(viewer, id, visitor)
  }

  @Get('me')
  me(@CurrentViewer() viewer: Viewer, @CurrentSession() session: SessionRow) {
    return this.auth.me(viewer, session)
  }
}
