import { Injectable } from '@nestjs/common'
import { hash, verify } from '@node-rs/argon2'
import { lastCompleteMonth, type LoginOptionsDto, type MeDto } from '@rappen/core'
import { Clock } from '../common/clock.js'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { DEMO_EMAILS } from '../demo/people.js'
import { LoginRateLimit } from './rate-limit.js'
import { COOKIE, openSession, readCookie, sealSession, SESSION_DAYS } from './session.js'

export const isDemo = () => process.env['DEMO_MODE'] === 'true'

@Injectable()
export class AuthService {
  /** Compared against when the email is unknown, so both cases take equally long. */
  private readonly decoy = hash('no such person')

  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly clock: Clock,
  ) {}

  private seal(user: { id: string; sessionVersion: number }) {
    return sealSession({ userId: user.id, version: user.sessionVersion, expires: Date.now() + SESSION_DAYS * 86_400_000 })
  }

  async login(emailInput: string, password: string, address: string): Promise<string> {
    const email = emailInput.trim().toLowerCase()
    if (!this.limit.attempt(email, address)) throw new AppError('too-many-attempts')
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, sessionVersion: true } })
    const matches = await verify(user?.passwordHash ?? (await this.decoy), password)
    if (!user || !matches) throw new AppError('login-failed')
    this.limit.succeeded(email, address)
    return this.seal(user)
  }

  /** Who a cookie belongs to. Null when there is none, it is forged, or its owner logged out. */
  async viewerOf(cookies: string | undefined): Promise<Viewer | null> {
    const session = openSession(readCookie(cookies, COOKIE), Date.now())
    const user = session && (await this.prisma.user.findUnique({ where: { id: session.userId }, select: { id: true, householdId: true, sessionVersion: true } }))
    return user && user.sessionVersion === session.version ? { userId: user.id, householdId: user.householdId } : null
  }

  async options(): Promise<LoginOptionsDto> {
    if (!isDemo()) return { demo: [] }
    return { demo: await this.prisma.user.findMany({ where: { email: { in: Object.values(DEMO_EMAILS) } }, select: { name: true, email: true }, orderBy: { name: 'asc' } }) }
  }

  async demoLogin(email: string): Promise<string> {
    if (!isDemo()) throw new AppError('not-found')
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, sessionVersion: true } })
    if (!user) throw new AppError('not-found')
    return this.seal(user)
  }

  async logout(viewer: Viewer) {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { sessionVersion: { increment: 1 } } })
  }

  async me(viewer: Viewer): Promise<MeDto> {
    const users = await this.prisma.user.findMany({ where: { householdId: viewer.householdId }, select: { id: true, name: true } })
    const today = this.clock.today()
    return {
      id: viewer.userId,
      name: users.find((u) => u.id === viewer.userId)!.name,
      partnerName: users.find((u) => u.id !== viewer.userId)?.name ?? '',
      today,
      lastCompleteMonth: lastCompleteMonth(today),
    }
  }
}
