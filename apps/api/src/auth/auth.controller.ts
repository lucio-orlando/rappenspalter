import { Body, Controller, Get, HttpCode, Post, Put, Req, Res } from '@nestjs/common'
import { LANGUAGES, PASSWORD_MINIMUM } from '@rappen/core'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { Public } from './auth.guard.js'
import { AuthService, type Login as SealedLogin } from './auth.service.js'
import { COOKIE, SESSION_DAYS } from './session.js'

const Login = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200), stay: z.boolean().default(false) })
const NewPassword = z.object({ current: z.string().min(1).max(200), next: z.string().min(PASSWORD_MINIMUM).max(200) })
const Speak = z.object({ language: z.enum(LANGUAGES.map(([code]) => code)) })
const DemoLogin = z.object({ email: z.string().max(200) })

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env['COOKIE_SECURE'] === 'true',
  path: '/',
})

/** Without a lifetime, the browser forgets the cookie when it closes. */
export const remember = (response: Response, { cookie, stay }: SealedLogin) =>
  void response.cookie(COOKIE, cookie, { ...cookieOptions(), ...(stay ? { maxAge: SESSION_DAYS * 86_400_000 } : {}) })

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Get('options')
  options() {
    return this.auth.options()
  }

  /** Asked before anything else, so that being signed out is an answer and not an error. */
  @Public()
  @Get('session')
  async session(@Req() request: Request) {
    return { signedIn: (await this.auth.viewerOf(request.headers.cookie)) !== null }
  }

  @Public()
  @HttpCode(204)
  @Post('login')
  async login(
    @Body(new ZodPipe(Login)) body: z.infer<typeof Login>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    remember(response, await this.auth.login(body.email, body.password, body.stay, request.ip ?? ''))
  }

  @Public()
  @HttpCode(204)
  @Post('demo')
  async demo(@Body(new ZodPipe(DemoLogin)) body: z.infer<typeof DemoLogin>, @Res({ passthrough: true }) response: Response) {
    remember(response, await this.auth.demoLogin(body.email))
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@CurrentViewer() viewer: Viewer, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(viewer)
    response.clearCookie(COOKIE, cookieOptions())
  }

  /** For this browser only, after a time without activity. Logging out ends the sessions everywhere. */
  @Public()
  @HttpCode(204)
  @Post('leave')
  leave(@Res({ passthrough: true }) response: Response) {
    response.clearCookie(COOKIE, cookieOptions())
  }

  /** Sent by the page when somebody touches it. Loading data does not count, a page does that alone. */
  @HttpCode(204)
  @Post('active')
  active(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const renewed = this.auth.renew(request.headers.cookie)
    if (renewed) remember(response, renewed)
  }

  @HttpCode(204)
  @Put('password')
  async changePassword(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodPipe(NewPassword)) { current, next }: z.infer<typeof NewPassword>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    remember(response, await this.auth.changePassword(viewer, request.headers.cookie, current, next, request.ip ?? ''))
  }

  @HttpCode(204)
  @Put('language')
  speak(@CurrentViewer() viewer: Viewer, @Body(new ZodPipe(Speak)) { language }: z.infer<typeof Speak>) {
    return this.auth.speak(viewer, language)
  }

  @Get('me')
  me(@CurrentViewer() viewer: Viewer, @Req() request: Request) {
    return this.auth.me(viewer, request.headers.cookie)
  }
}
