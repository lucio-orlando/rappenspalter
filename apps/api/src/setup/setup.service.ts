import { Injectable } from '@nestjs/common'
import type { InviteDto, SetupStep } from '@rappen/core'
import { AuthService } from '../auth/auth.service.js'
import type { Login } from '../auth/cookies.js'
import { LoginLog } from '../auth/login-log.js'
import { hashPassword, newPassword, refuseWeak } from '../auth/passwords.js'
import { LoginRateLimit, tries } from '../auth/rate-limit.js'
import { SecondStep } from '../auth/second-step.service.js'
import { codeStamp, codeStamps, isSame, newCode } from '../auth/secrets.js'
import type { SessionRow } from '../auth/sessions.js'
import type { Visitor } from '../auth/visitor.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { isOpenDemo, isServer, settings } from '../common/settings.js'
import type { Viewer } from '../common/viewer.js'
import { createStandardCategories } from '../household/categories.service.js'
import { Mailer } from '../mail/mailer.js'

const INVITE_DAYS = 7
/** So long after a complete login, the setup goes on without asking for the password again. */
const FRESH_MINUTES = 5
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
    private readonly secondStep: SecondStep,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
  ) {}

  /** Only the very first visitor of an installation can do this, on a server with the code from its settings. Afterwards it does not exist any more. */
  async create({ name, email, password, partnerName, setupCode }: NewHousehold, visitor: Visitor): Promise<Login> {
    if (isOpenDemo() || (await this.prisma.user.count())) throw notFound()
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
    return this.auth.enter({ id: user.id, ...newPassword(passwordHash) }, visitor)
  }

  /** Whoever joins stays for good. So an open screen is not enough, except for somebody who has just logged in and is setting up. */
  private async prove(session: SessionRow, viewer: Viewer, { password, code }: { password: string; code: string }, visitor: Visitor) {
    if (password) return this.secondStep.prove(session, password, code, visitor)
    const { setupStep, setupDone } = await this.prisma.user.findUniqueOrThrow({ where: { id: viewer.userId }, select: { setupStep: true, setupDone: true } })
    if (setupStep === null || setupDone || session.createdAt.getTime() + FRESH_MINUTES * 60_000 <= Date.now()) throw new AppError('proof-needed')
  }

  /** The place of the partner, while it is free. */
  private freePlace = ({ householdId, userId }: Viewer) => ({ householdId, id: { not: userId }, passwordHash: null })

  /** A new code replaces the one before. Nobody can be invited into a place that is taken. */
  async invite(viewer: Viewer, session: SessionRow, proof: { password: string; code: string }, visitor: Visitor): Promise<InviteDto> {
    if (!(await this.prisma.user.count({ where: this.freePlace(viewer) }))) throw notFound()
    await this.prove(session, viewer, proof, visitor)
    const code = newCode()
    const expires = new Date(Date.now() + INVITE_DAYS * 86_400_000)
    const { count } = await this.prisma.user.updateMany({
      where: this.freePlace(viewer),
      data: { inviteHash: codeStamp('invitation', code), inviteExpires: expires },
    })
    if (!count) throw notFound()
    await this.log.write(viewer.userId, 'invited', visitor)
    return { code, days: INVITE_DAYS }
  }

  async withdraw(viewer: Viewer, visitor: Visitor): Promise<void> {
    const { count } = await this.prisma.user.updateMany({ where: { ...this.freePlace(viewer), inviteHash: { not: null } }, data: { inviteHash: null, inviteExpires: null } })
    if (!count) throw notFound()
    await this.log.write(viewer.userId, 'invite-withdrawn', visitor)
  }

  async join(code: string, email: string, password: string, visitor: Visitor): Promise<Login> {
    await this.countCode(visitor)
    const open = { inviteHash: { in: codeStamps('invitation', code) }, inviteExpires: { gt: new Date() }, passwordHash: null }
    const invited = await this.prisma.user.findFirst({ where: open, select: { id: true, name: true, householdId: true } })
    if (!invited) throw new AppError('code-wrong')
    await this.limit.succeeded(tries.codes(visitor.address), visitor.address)
    // Only somebody with a valid code learns this.
    if (await this.prisma.user.count({ where: { email } })) throw new AppError('email-taken')
    await refuseWeak(password, invited.name, email)
    const passwordHash = await hashPassword(password)
    const { count } = await this.prisma.user.updateMany({
      where: { id: invited.id, ...open },
      data: { email, ...newPassword(passwordHash), inviteHash: null, inviteExpires: null },
    })
    if (!count) throw new AppError('code-wrong')
    await this.tellInviter(invited, visitor)
    return this.auth.enter({ id: invited.id, ...newPassword(passwordHash) }, visitor)
  }

  /** If it was a stranger, the one who gave the code away has to hear of it at once. */
  private async tellInviter({ id, householdId }: { id: string; householdId: string }, visitor: Visitor) {
    for (const other of await this.prisma.user.findMany({ where: { householdId, id: { not: id }, passwordHash: { not: null } }, select: { id: true, email: true, language: true } })) {
      await this.log.write(other.id, 'partner-joined', visitor)
      this.mailer.sendLater(other, 'partnerJoined', visitor.device, visitor.address)
    }
  }

  /** By address only: these codes are too long to guess, and a stranger must not keep the partner waiting. */
  private async countCode(visitor: Visitor) {
    if (!(await this.limit.attempt(tries.codes(visitor.address), visitor.address))) throw new AppError('too-many-attempts')
  }

  async goTo(viewer: Viewer, step: SetupStep | null): Promise<void> {
    // Finished once is finished: somebody may go through it again, but inviting stays as strict as it is afterwards.
    if (step) await this.prisma.user.updateMany({ where: { id: viewer.userId, setupStep: null }, data: { setupDone: true } })
    await this.prisma.user.update({ where: { id: viewer.userId }, data: { setupStep: step, ...(step ? {} : { setupDone: true }) } })
  }
}
