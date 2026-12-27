import { Injectable } from '@nestjs/common'
import { type Language, lastCompleteMonth, type LoginEventKind, type LoginOptionsDto, type MeDto, type SafetyDto, type SessionStateDto, type SetupStep } from '@rappen/core'
import { BackupWatch } from '../common/backup-watch.js'
import { Clock } from '../common/clock.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { canMail, isDemo, isOpenDemo, isServer, passwordMinimum } from '../common/settings.js'
import type { Viewer } from '../common/viewer.js'
import { OpenDemo } from '../demo/open-demo.service.js'
import { DEMO_EMAILS } from '../demo/people.js'
import { Mailer } from '../mail/mailer.js'
import { houseIn, knownAs, knownForPassword, type Login, markKnown, sealAgain } from './cookies.js'
import { LoginLog } from './login-log.js'
import { hashPassword, isPassword, isWeak, newPassword, refuseWeak, seedOf, TooBusy } from './passwords.js'
import { LoginRateLimit, tries } from './rate-limit.js'
import { SecondStep } from './second-step.service.js'
import { IDLE_MINUTES, type SessionRow, Sessions } from './sessions.js'
import type { Visitor } from './visitor.js'

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly clock: Clock,
    private readonly sessions: Sessions,
    private readonly secondStep: SecondStep,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
    private readonly backups: BackupWatch,
    private readonly openDemo: OpenDemo,
  ) {}

  /** The password was right, or somebody has just chosen it. What comes next depends on where the app runs. */
  enter = (user: { id: string; passwordHash: string; passwordMark: null }, visitor: Visitor): Promise<Login> => this.sessions.open(user, visitor, { next: isServer() ? 'second-step' : null })

  async login(emailInput: string, password: string, stay: boolean, visitor: Visitor): Promise<Login> {
    const email = emailInput.trim().toLowerCase()
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, householdId: true, name: true, email: true, language: true, passwordHash: true, passwordMark: true, totpKey: true } })
    // A browser they have used before counts alone, so that strangers who guess cannot keep them out.
    const known = knownForPassword(visitor.cookies, user)
    const who = tries.login(email, known), address = known ? null : visitor.address
    if (!(await this.limit.attempt(who, address))) throw new AppError('too-many-attempts')
    const right = await isPassword(user?.passwordHash, password, known ? 'known' : 'stranger').catch(async (error: unknown) => {
      if (error instanceof TooBusy) await this.limit.givenBack(who, address)
      throw error
    })
    if (!right || !user) {
      if (user?.passwordHash) this.log.writeLater(user.id, 'wrong-password', visitor)
      // The same line, or a guard that reads them would show who lives here.
      else this.log.warn('wrong-password', visitor)
      throw new AppError('login-failed')
    }
    await this.limit.succeeded(who, address)
    // Only if nobody has done it meanwhile, or chosen a new password.
    // When it is too busy for that, the next login does it.
    const anew = right === 'outdated' && (await hashPassword(password).catch(() => null))
    if (anew) await this.prisma.user.updateMany({ where: { id: user.id, passwordHash: user.passwordHash }, data: { passwordHash: anew, passwordMark: seedOf(user) } })
    // Its mark may be sealed the way it was before, and must still fit after this.
    const mark = known ? { known: sealAgain(visitor.cookies, user) } : {}
    // Chosen before the app moved to a server.
    if (isServer() && (await isWeak(password, [user.name, user.email]))) {
      await this.log.write(user.id, 'password-outdated', visitor, { mail: !known })
      void this.log.reportUnfinished().catch(() => undefined)
      throw new AppError('password-outdated')
    }
    const next = user.totpKey ? 'code' : isServer() ? 'second-step' : null
    if (!next) return this.secondStep.complete({ user }, visitor, stay)
    const half = await this.sessions.open(user, visitor, { stay, next })
    await this.log.halfway(user.id, half.id, half.expires, visitor, !knownAs(visitor.cookies, user))
    return { ...half, ...mark }
  }

  async state(cookies: string | undefined): Promise<SessionStateDto> {
    const session = await this.sessions.find(cookies)
    return { signedIn: !!session && !session.next, next: (session?.next ?? null) as SessionStateDto['next'] }
  }

  /** Only this browser. */
  async leave(cookies: string | undefined) {
    const session = await this.sessions.find(cookies)
    if (session) await this.sessions.end(session.id, session.userId)
  }

  /** Needs the old password and the phone, also at an open screen, and ends every other session. */
  async changePassword(session: SessionRow, current: string, next: string, code: string, visitor: Visitor): Promise<Login> {
    const { user } = session
    // First, because a code from the phone works only once.
    await refuseWeak(next, user.name, user.email)
    const proved = await this.secondStep.prove(session, current, code, visitor)
    const newHash = await hashPassword(next)
    await this.prisma.$transaction(async (tx) => {
      // A link from a mail may have been faster. Then that password stays.
      const [now] = await tx.$queryRaw<{ passwordHash: string | null; passwordMark: string | null }[]>`select "passwordHash", "passwordMark" from "User" where id = ${user.id} for update`
      if (!now || seedOf(now) !== seedOf(proved)) throw new AppError('signed-out')
      await tx.user.update({ where: { id: user.id }, data: newPassword(newHash) })
      await tx.session.deleteMany({ where: { userId: user.id } })
      // A link that is still in a mailbox must not undo this.
      await tx.passwordReset.deleteMany({ where: { userId: user.id } })
    })
    await this.log.write(user.id, 'password-changed', visitor)
    this.mailer.sendLater(user, 'passwordChanged')
    const changed = { id: user.id, ...newPassword(newHash) }
    return { ...(await this.sessions.open(changed, visitor, { stay: session.stay })), known: markKnown(visitor.cookies, changed) }
  }

  async options(): Promise<LoginOptionsDto> {
    const here = { server: isServer(), mail: canMail(), passwordMinimum: passwordMinimum(), openDemo: isOpenDemo() }
    if (here.openDemo) return { ...here, demo: [{ name: 'Lea', email: DEMO_EMAILS.lea }, { name: 'Marco', email: DEMO_EMAILS.marco }], fresh: false, invited: false }
    const [people, waiting, demo] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { passwordHash: null } }),
      isDemo() ? this.prisma.user.findMany({ where: { email: { in: Object.values(DEMO_EMAILS) } }, select: { name: true, email: true }, orderBy: { name: 'asc' } }) : [],
    ])
    return { ...here, demo: demo.map(({ name, email }) => ({ name, email: email! })), fresh: people === 0, invited: waiting > 0 }
  }

  async demoLogin(email: string, visitor: Visitor): Promise<Login & { house?: string }> {
    if (!isDemo() || isServer()) throw notFound()
    if (isOpenDemo()) {
      const user = await this.openDemo.enter(email, houseIn(visitor.cookies), visitor.address)
      return { ...(await this.sessions.open(user, visitor, { stay: true })), house: user.householdId }
    }
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, passwordHash: true, passwordMark: true } })
    if (!user) throw notFound()
    // Nothing to protect: the people and their money are invented.
    return this.sessions.open(user, visitor, { stay: true })
  }

  async speak(viewer: Viewer, language: Language) {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { language } })
  }

  async logout(viewer: Viewer, visitor: Visitor) {
    await this.sessions.endAll(viewer.userId)
    await this.log.write(viewer.userId, 'logged-out', visitor)
  }

  async endSession(viewer: Viewer, id: string, visitor: Visitor) {
    if (!(await this.sessions.end(id, viewer.userId))) throw notFound()
    await this.log.write(viewer.userId, 'session-ended', visitor)
  }

  async safety(session: SessionRow): Promise<SafetyDto> {
    const [sessions, events, codesLeft] = await Promise.all([this.sessions.list(session.userId), this.log.latest(session.userId), this.secondStep.codesLeft(session.userId)])
    const rows = sessions.map(({ createdAt, activeAt, seenAt, ...s }) => ({ ...s, since: createdAt.toISOString(), activeAt: activeAt.toISOString(), seenAt: seenAt.toISOString(), here: s.id === session.id }))
    return {
      secondStep: !!session.user.totpKey,
      codesLeft,
      sessions: rows.sort((a, b) => Number(b.here) - Number(a.here)),
      events: events.map(({ at, kind, ...e }) => ({ ...e, at: at.toISOString(), kind: kind as LoginEventKind })),
    }
  }

  async me(viewer: Viewer, session: SessionRow): Promise<MeDto> {
    const users = await this.prisma.user.findMany({ where: { householdId: viewer.householdId }, select: { id: true, name: true, passwordHash: true, setupStep: true, inviteHash: true, inviteExpires: true } })
    const [mine, partner] = [users.find((u) => u.id === viewer.userId)!, users.find((u) => u.id !== viewer.userId)]
    const today = this.clock.today()
    return {
      id: viewer.userId,
      name: mine.name,
      language: viewer.language,
      partnerName: partner?.name ?? '',
      partnerJoined: !!partner?.passwordHash,
      inviteUntil: partner?.inviteHash && partner.inviteExpires! > new Date() ? partner.inviteExpires!.toISOString() : null,
      setup: mine.setupStep as SetupStep | null,
      idleMinutes: session.stay ? null : IDLE_MINUTES,
      secondStep: !!session.user.totpKey,
      oldCodes: await this.secondStep.hasOldCodes(viewer.userId),
      server: isServer(),
      backup: await this.backups.state(),
      today,
      lastCompleteMonth: lastCompleteMonth(today),
    }
  }
}
