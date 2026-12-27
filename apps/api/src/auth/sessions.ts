import { Injectable } from '@nestjs/common'
import type { LoginNext } from '@rappen/core'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { type OpenedLogin, SESSION_DAYS, tokenIn } from './cookies.js'
import { fingerprint, newToken } from './secrets.js'
import type { Visitor } from './visitor.js'

/** Those who do not ask to stay: how long nobody may do anything. */
export const IDLE_MINUTES = 15
/** The browser reports activity once a minute, so the server waits a little longer than the browser does. */
const SLACK_MINUTES = 2
const LONGEST_HOURS = 12
/** To find the phone and type a code. */
const HALFWAY_MINUTES = 10
const MINUTE = 60_000

const WITH_USER = { user: { select: { id: true, householdId: true, language: true, name: true, email: true, totpKey: true, passwordHash: true } } } as const

/** Who is logged in where. The cookie holds a secret, the table only its fingerprint. */
@Injectable()
export class Sessions {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Only while the password is still the one that was checked, and a second step has not appeared meanwhile.
   * The lock makes a new password wait, and then it ends this session too.
   */
  async open({ id: userId, passwordHash }: { id: string; passwordHash: string | null }, { address, device }: Visitor, { stay = false, next = null }: { stay?: boolean; next?: LoginNext | null } = {}): Promise<OpenedLogin> {
    const now = Date.now()
    await this.prisma.session.deleteMany({ where: { expires: { lte: new Date(now) } } })
    const token = newToken()
    const minutes = next ? HALFWAY_MINUTES : stay ? SESSION_DAYS * 1440 : LONGEST_HOURS * 60
    const expires = new Date(now + minutes * MINUTE)
    const { id } = await this.prisma.$transaction(async (tx) => {
      const [user] = await tx.$queryRaw<{ passwordHash: string | null; totpKey: string | null }[]>`select "passwordHash", "totpKey" from "User" where id = ${userId} for share`
      if (!user || user.passwordHash !== passwordHash || (next === 'second-step' && user.totpKey)) throw new AppError('signed-out')
      return tx.session.create({
        data: { userId, tokenHash: fingerprint(token), next, stay, device, address, createdAt: new Date(now), activeAt: new Date(now), expires },
        select: { id: true },
      })
    })
    // Halfway in, nothing is kept when the browser closes.
    return { id, expires, token, stay: stay && !next }
  }

  /** Null when there is none, it is forged, it has ended, or nobody was there for too long. */
  async find(cookies: string | undefined) {
    const token = tokenIn(cookies)
    const session = token ? await this.prisma.session.findUnique({ where: { tokenHash: fingerprint(token) }, include: WITH_USER }) : null
    const now = Date.now()
    if (!session || session.expires.getTime() <= now) return null
    if (!session.stay && session.activeAt.getTime() + (IDLE_MINUTES + SLACK_MINUTES) * MINUTE <= now) return null
    return session
  }

  touch = (id: string) => this.prisma.session.updateMany({ where: { id }, data: { activeAt: new Date() } })

  /** False when it is not theirs or already over. */
  async end(id: string, userId: string): Promise<boolean> {
    return (await this.prisma.session.deleteMany({ where: { id, userId } })).count > 0
  }
  endAll = (userId: string) => this.prisma.session.deleteMany({ where: { userId } })

  list(userId: string) {
    const now = Date.now()
    return this.prisma.session.findMany({
      where: { userId, next: null, expires: { gt: new Date(now) }, OR: [{ stay: true }, { activeAt: { gt: new Date(now - (IDLE_MINUTES + SLACK_MINUTES) * MINUTE) } }] },
      select: { id: true, device: true, address: true, createdAt: true, activeAt: true, stay: true },
      orderBy: { createdAt: 'desc' },
    })
  }
}
export type SessionRow = NonNullable<Awaited<ReturnType<Sessions['find']>>>
