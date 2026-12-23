import { createHash, randomInt } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { hash } from '@node-rs/argon2'
import type { InviteDto, SetupStep } from '@rappen/core'
import { AuthService, type Login } from '../auth/auth.service.js'
import { LoginRateLimit } from '../auth/rate-limit.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { createStandardCategories } from '../household/categories.service.js'

const INVITE_DAYS = 7
/** Without letters and digits that look alike on a screen. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const FIRST_HOUSEHOLD = 4710

const fingerprint = (code: string) => createHash('sha256').update(code.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex')

export interface NewHousehold {
  name: string
  email: string
  password: string
  partnerName: string
}

/** From an empty installation to two people who can log in. */
@Injectable()
export class SetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly limit: LoginRateLimit,
  ) {}

  /** Only the very first visitor of an installation can do this. Afterwards it does not exist any more. */
  async create({ name, email, password, partnerName }: NewHousehold): Promise<Login> {
    if (await this.prisma.user.count()) throw notFound()
    const passwordHash = await hash(password)
    const user = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(${FIRST_HOUSEHOLD})`
      if (await tx.user.count()) throw notFound()
      const { id: householdId } = await tx.household.create({ data: { name: `${name} and ${partnerName}` }, select: { id: true } })
      await createStandardCategories(tx, householdId)
      await tx.user.create({ data: { householdId, name: partnerName, setupStep: 'accounts' } })
      return tx.user.create({ data: { householdId, name, email, passwordHash, setupStep: 'accounts' }, select: { id: true, sessionVersion: true } })
    })
    return this.auth.seal(user)
  }

  /** A new code replaces the one before. Nobody can be invited into a place that is taken. */
  async invite(viewer: Viewer): Promise<InviteDto> {
    const code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('')
    const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000)
    const { count } = await this.prisma.user.updateMany({
      where: { householdId: viewer.householdId, id: { not: viewer.userId }, passwordHash: null },
      data: { inviteHash: fingerprint(code), inviteExpires: expires },
    })
    if (!count) throw notFound()
    return { code: `${code.slice(0, 5)}-${code.slice(5)}`, days: INVITE_DAYS }
  }

  async join(code: string, email: string, password: string, address: string): Promise<Login> {
    if (!(await this.limit.attempt('an invitation', address))) throw new AppError('too-many-attempts')
    const open = { inviteHash: fingerprint(code), inviteExpires: { gt: new Date() }, passwordHash: null }
    const invited = await this.prisma.user.findFirst({ where: open, select: { id: true, sessionVersion: true } })
    if (!invited) throw new AppError('code-wrong')
    await this.limit.succeeded('an invitation', address)
    // Only somebody with a valid code learns this.
    if (await this.prisma.user.count({ where: { email } })) throw new AppError('email-taken')
    const { count } = await this.prisma.user.updateMany({
      where: { id: invited.id, ...open },
      data: { email, passwordHash: await hash(password), inviteHash: null, inviteExpires: null },
    })
    if (!count) throw new AppError('code-wrong')
    return this.auth.seal(invited)
  }

  async goTo(viewer: Viewer, step: SetupStep | null): Promise<void> {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { setupStep: step } })
  }
}
