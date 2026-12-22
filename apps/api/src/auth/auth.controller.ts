import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { CurrentViewer, type Viewer } from '../common/viewer.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { Public } from './auth.guard.js'
import { AuthService } from './auth.service.js'
import { COOKIE, SESSION_DAYS } from './session.js'

const Login = z.object({ email: z.string().min(1).max(200), password: z.string().min(1).max(200) })
const DemoLogin = z.object({ email: z.string().max(200) })

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env['COOKIE_SECURE'] === 'true',
  path: '/',
})

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private remember(response: Response, cookie: string) {
    response.cookie(COOKIE, cookie, { ...cookieOptions(), maxAge: SESSION_DAYS * 86_400_000 })
  }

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
    this.remember(response, await this.auth.login(body.email, body.password, request.ip ?? ''))
  }

  @Public()
  @HttpCode(204)
  @Post('demo')
  async demo(@Body(new ZodPipe(DemoLogin)) body: z.infer<typeof DemoLogin>, @Res({ passthrough: true }) response: Response) {
    this.remember(response, await this.auth.demoLogin(body.email))
  }

  @HttpCode(204)
  @Post('logout')
  async logout(@CurrentViewer() viewer: Viewer, @Res({ passthrough: true }) response: Response) {
    await this.auth.logout(viewer)
    response.clearCookie(COOKIE, cookieOptions())
  }

  @Get('me')
  me(@CurrentViewer() viewer: Viewer) {
    return this.auth.me(viewer)
  }
}
