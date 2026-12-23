import { Injectable } from '@nestjs/common'
import { hash, verify } from '@node-rs/argon2'
import { isLanguage, type Language, lastCompleteMonth, type LoginOptionsDto, type MeDto, type SetupStep } from '@rappen/core'
import { Clock } from '../common/clock.js'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { DEMO_EMAILS } from '../demo/people.js'
import { LoginRateLimit } from './rate-limit.js'
import { COOKIE, openSession, readCookie, sealSession, type Session, expiresAt, IDLE_MINUTES } from './session.js'

export const isDemo = () => process.env['DEMO_MODE'] === 'true'

/** A sealed cookie, and whether the browser keeps it when it closes. */
export interface Login {
  cookie: string
  stay: boolean
}

@Injectable()
export class AuthService {
  /** Compared against when the email is unknown, so both cases take equally long. */
  private readonly decoy = hash('no such person')

  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly clock: Clock,
  ) {}

  seal(user: { id: string; sessionVersion: number }, stay = false): Login {
    return { cookie: sealSession({ userId: user.id, version: user.sessionVersion, expires: expiresAt(stay, Date.now()), stay }), stay }
  }

  async login(emailInput: string, password: string, stay: boolean, address: string): Promise<Login> {
    const email = emailInput.trim().toLowerCase()
    if (!(await this.limit.attempt(email, address))) throw new AppError('too-many-attempts')
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, sessionVersion: true } })
    const matches = await verify(user?.passwordHash ?? (await this.decoy), password)
    if (!user?.passwordHash || !matches) throw new AppError('login-failed')
    await this.limit.succeeded(email, address)
    return this.seal(user, stay)
  }

  /** Who a cookie belongs to. Null when there is none, it is forged, or its owner logged out. */
  async viewerOf(cookies: string | undefined): Promise<Viewer | null> {
    const session = this.sessionOf(cookies)
    const user = session && (await this.prisma.user.findUnique({ where: { id: session.userId }, select: { id: true, householdId: true, sessionVersion: true, language: true } }))
    if (!user || user.sessionVersion !== session.version) return null
    return { userId: user.id, householdId: user.householdId, language: isLanguage(user.language) ? user.language : 'en' }
  }

  private sessionOf(cookies: string | undefined): Session | null {
    return openSession(readCookie(cookies, COOKIE), Date.now())
  }

  /** Somebody is there: the time without activity starts again. Null when there is nothing to renew. */
  renew(cookies: string | undefined): Login | null {
    const session = this.sessionOf(cookies)
    return session && !session.stay ? this.seal({ id: session.userId, sessionVersion: session.version }) : null
  }

  /** Needs the old password, also at an open screen, and ends every other session. */
  async changePassword(viewer: Viewer, cookies: string | undefined, current: string, next: string, address: string): Promise<Login> {
    // Counted apart from the login, so that guessing here locks nobody out there.
    const who = `password of ${viewer.userId}`
    if (!(await this.limit.attempt(who, address))) throw new AppError('too-many-attempts')
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: viewer.userId }, select: { passwordHash: true } })
    if (!passwordHash || !(await verify(passwordHash, current))) throw new AppError('password-wrong')
    await this.limit.succeeded(who, address)
    const user = await this.prisma.user.update({
      where: { id: viewer.userId },
      data: { passwordHash: await hash(next), sessionVersion: { increment: 1 } },
      select: { id: true, sessionVersion: true },
    })
    return this.seal(user, this.sessionOf(cookies)?.stay)
  }

  async options(): Promise<LoginOptionsDto> {
    const [people, waiting, demo] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { passwordHash: null } }),
      isDemo() ? this.prisma.user.findMany({ where: { email: { in: Object.values(DEMO_EMAILS) } }, select: { name: true, email: true }, orderBy: { name: 'asc' } }) : [],
    ])
    return { demo: demo.map(({ name, email }) => ({ name, email: email! })), fresh: people === 0, invited: waiting > 0 }
  }

  async demoLogin(email: string): Promise<Login> {
    if (!isDemo()) throw new AppError('not-found')
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, sessionVersion: true } })
    if (!user) throw new AppError('not-found')
    // Nothing to protect: the people and their money are invented.
    return this.seal(user, true)
  }

  async speak(viewer: Viewer, language: Language) {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { language } })
  }

  async logout(viewer: Viewer) {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { sessionVersion: { increment: 1 } } })
  }

  async me(viewer: Viewer, cookies: string | undefined): Promise<MeDto> {
    const users = await this.prisma.user.findMany({ where: { householdId: viewer.householdId }, select: { id: true, name: true, passwordHash: true, setupStep: true } })
    const [mine, partner] = [users.find((u) => u.id === viewer.userId)!, users.find((u) => u.id !== viewer.userId)]
    const today = this.clock.today()
    return {
      id: viewer.userId,
      name: mine.name,
      language: viewer.language,
      partnerName: partner?.name ?? '',
      partnerJoined: !!partner?.passwordHash,
      setup: mine.setupStep as SetupStep | null,
      idleMinutes: this.sessionOf(cookies)?.stay ? null : IDLE_MINUTES,
      today,
      lastCompleteMonth: lastCompleteMonth(today),
    }
  }
}
