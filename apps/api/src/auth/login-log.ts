import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import type { LoginEventKind } from '@rappen/core'
import { PrismaService } from '../common/prisma.service.js'
import { Mailer } from '../mail/mailer.js'
import { LoginRateLimit, tries } from './rate-limit.js'
import type { Visitor } from './visitor.js'

const DAYS = 90
/** Somebody who keeps guessing must not fill the disk. */
const MOST = 300
/** What others can cause: strangers, and those who have the password. Each is counted apart, so that it does not push out the rest. */
const NOISE: LoginEventKind[][] = [['wrong-password', 'wrong-code'], ['password-only', 'password-outdated'], ['reset-asked'], ['session-moved']]
const MOST_NOISE = 100
const SHOWN = 30, SHOWN_NOISE = 20
/** Everything that is not said to be of one kind of noise. */
const GROUPS = [...NOISE.map((kinds) => ({ in: kinds })), { notIn: NOISE.flat() }]
const isNoise = (group: (typeof GROUPS)[number]) => 'in' in group
const groupOf = (kind: LoginEventKind) => GROUPS.find((group) => ('in' in group ? group.in.includes(kind) : true))!
const shown = () => ({ OR: [{ hiddenUntil: null }, { hiddenUntil: { lte: new Date() } }] })
const FIELDS = { id: true, at: true, kind: true, device: true, address: true } as const

/** What happened to a login. Holds no passwords and no codes. */
@Injectable()
export class LoginLog implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Login')
  private daily?: NodeJS.Timeout
  private minutely?: NodeJS.Timeout
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly mailer: Mailer,
  ) {}

  /** Also when nobody logs in for months. */
  onModuleInit() {
    const tidy = () => void this.forgetOld().catch(() => this.log.error('Old events were not deleted'))
    tidy()
    this.daily = setInterval(tidy, 86_400_000).unref()
    this.minutely = setInterval(() => void this.reportUnfinished().catch(() => this.log.error('Unfinished logins were not reported')), 60_000).unref()
  }
  onModuleDestroy() {
    clearInterval(this.daily)
    clearInterval(this.minutely)
  }
  private forgetOld = () => this.prisma.loginEvent.deleteMany({ where: { at: { lt: new Date(Date.now() - DAYS * 86_400_000) } } })

  async write(userId: string, kind: LoginEventKind, { address, device }: Pick<Visitor, 'address' | 'device'>, more: { id?: string; hiddenUntil?: Date; mail?: boolean } = {}) {
    const now = Date.now()
    // Also for the log of the server, so that a guard like fail2ban can see it. No name and no email.
    if (kind === 'wrong-password' || kind === 'wrong-code') this.warn(kind, { address })
    await this.prisma.loginEvent.create({ data: { ...more, userId, kind, device, address, at: new Date(now) } })
    await this.forgetOld()
    const group = groupOf(kind)
    const same = { userId, kind: group }
    const [oldest] = await this.prisma.loginEvent.findMany({ where: same, orderBy: { at: 'desc' }, skip: isNoise(group) ? MOST_NOISE : MOST, take: 1, select: { at: true } })
    if (oldest) await this.prisma.loginEvent.deleteMany({ where: { ...same, at: { lte: oldest.at } } })
  }

  warn = (kind: LoginEventKind, { address }: Pick<Visitor, 'address'>) => this.log.warn(`${kind} from ${address}`)

  /** Does not wait, so that nobody can tell from the time whether a person exists. */
  writeLater(userId: string, kind: LoginEventKind, visitor: Visitor) {
    void this.write(userId, kind, visitor).catch(() => this.log.error('An event was not written down'))
  }

  /**
   * The password was right, and the code is still missing. Written down now, because a stranger can leave in many ways.
   * It stays hidden as long as this login can still be finished.
   */
  halfway = (userId: string, sessionId: string, until: Date, visitor: Visitor, mail: boolean) => this.write(userId, 'password-only', visitor, { id: sessionId, hiddenUntil: until, mail })
  finished = (sessionId: string) => this.prisma.loginEvent.deleteMany({ where: { id: sessionId, kind: 'password-only' } })

  /** Tells people by mail that somebody has their password. Once a day is enough. */
  async reportUnfinished() {
    const now = new Date()
    // Each is taken once, also with a second process.
    const due = await this.prisma.$queryRaw<{ userId: string; device: string; address: string; email: string | null; language: string }[]>`
      update "LoginEvent" e set "mail" = false from "User" u
      where u."id" = e."userId" and e."mail" and (e."hiddenUntil" is null or e."hiddenUntil" <= ${now})
      returning e."userId", e."device", e."address", u."email", u."language"`
    for (const { userId, device, address, ...to } of due) if (await this.mayTellAboutPassword(userId)) this.mailer.sendLater(to, 'passwordKnown', device, address)
  }
  /** True once a day. */
  mayTellAboutPassword = (userId: string) => this.limit.attempt(tries.mail('password known', userId), null)

  async latest(userId: string) {
    const newest = (group: (typeof GROUPS)[number]) => this.prisma.loginEvent.findMany({ where: { userId, kind: group, ...shown() }, orderBy: { at: 'desc' }, take: isNoise(group) ? SHOWN_NOISE : SHOWN, select: FIELDS })
    return (await Promise.all(GROUPS.map(newest))).flat().sort((a, b) => b.at.getTime() - a.at.getTime())
  }
}
