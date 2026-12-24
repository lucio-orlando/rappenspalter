import { Injectable } from '@nestjs/common'
import type { InviteDto, SetupStep } from '@rappen/core'
import { AuthService } from '../auth/auth.service.js'
import type { Login } from '../auth/cookies.js'
import { hashPassword, refuseWeak } from '../auth/passwords.js'
import { LoginRateLimit, tries } from '../auth/rate-limit.js'
import { codeStamp, isSame, newCode } from '../auth/secrets.js'
import type { Visitor } from '../auth/visitor.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { isServer, settings } from '../common/settings.js'
import type { Viewer } from '../common/viewer.js'
import { createStandardCategories } from '../household/categories.service.js'

const INVITE_DAYS = 7
const FIRST_HOUSEHOLD = 4710

export interface NewHousehold {
  name: string
  email: string
  password: string
  partnerName: string
  setupCode: string
}

/** From an empty installation to two people who can log in. */
@Injectable()
export class SetupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly limit: LoginRateLimit,
  ) {}

  /** Only the very first visitor of an installation can do this, on a server with the code from its settings. Afterwards it does not exist any more. */
  async create({ name, email, password, partnerName, setupCode }: NewHousehold, visitor: Visitor): Promise<Login> {
    if (await this.prisma.user.count()) throw notFound()
    if (isServer()) {
      await this.countCode(visitor)
      if (!isSame(setupCode.trim(), settings.setupCode())) throw new AppError('setup-code-wrong')
      await this.limit.succeeded(tries.codes(visitor.address), visitor.address)
    }
    await refuseWeak(password, name, email, partnerName)
    const passwordHash = await hashPassword(password)
    const user = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(${FIRST_HOUSEHOLD})`
      if (await tx.user.count()) throw notFound()
      const { id: householdId } = await tx.household.create({ data: { name: `${name} and ${partnerName}` }, select: { id: true } })
      await createStandardCategories(tx, householdId)
      await tx.user.create({ data: { householdId, name: partnerName, setupStep: 'accounts' } })
      return tx.user.create({ data: { householdId, name, email, passwordHash, setupStep: 'accounts' }, select: { id: true } })
    })
    return this.auth.enter({ id: user.id, passwordHash }, visitor)
  }

  /** A new code replaces the one before. Nobody can be invited into a place that is taken. */
  async invite(viewer: Viewer): Promise<InviteDto> {
    const code = newCode()
    const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000)
    const { count } = await this.prisma.user.updateMany({
      where: { householdId: viewer.householdId, id: { not: viewer.userId }, passwordHash: null },
      data: { inviteHash: codeStamp('invitation', code), inviteExpires: expires },
    })
    if (!count) throw notFound()
    return { code, days: INVITE_DAYS }
  }

  async join(code: string, email: string, password: string, visitor: Visitor): Promise<Login> {
    await this.countCode(visitor)
    const open = { inviteHash: codeStamp('invitation', code), inviteExpires: { gt: new Date() }, passwordHash: null }
    const invited = await this.prisma.user.findFirst({ where: open, select: { id: true, name: true } })
    if (!invited) throw new AppError('code-wrong')
    await this.limit.succeeded(tries.codes(visitor.address), visitor.address)
    // Only somebody with a valid code learns this.
    if (await this.prisma.user.count({ where: { email } })) throw new AppError('email-taken')
    await refuseWeak(password, invited.name, email)
    const passwordHash = await hashPassword(password)
    const { count } = await this.prisma.user.updateMany({
      where: { id: invited.id, ...open },
      data: { email, passwordHash, inviteHash: null, inviteExpires: null },
    })
    if (!count) throw new AppError('code-wrong')
    return this.auth.enter({ id: invited.id, passwordHash }, visitor)
  }

  /** By address only: these codes are too long to guess, and a stranger must not keep the partner waiting. */
  private async countCode(visitor: Visitor) {
    if (!(await this.limit.attempt(tries.codes(visitor.address), visitor.address))) throw new AppError('too-many-attempts')
  }

  async goTo(viewer: Viewer, step: SetupStep | null): Promise<void> {
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { setupStep: step } })
  }
}
