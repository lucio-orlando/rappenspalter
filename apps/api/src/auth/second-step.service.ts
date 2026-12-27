import { Injectable } from '@nestjs/common'
import type { NewSecondStepDto } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { isServer } from '../common/settings.js'
import { Mailer } from '../mail/mailer.js'
import { knownAs, type Login, markKnown } from './cookies.js'
import { LoginLog } from './login-log.js'
import { PasswordProof } from './password-proof.js'
import { forgetTries, LoginRateLimit, tries } from './rate-limit.js'
import { codeStamp, codeStamps, currentSecret, newCode, seal, secretName, secretNames, unseal } from './secrets.js'
import { type SessionRow, Sessions } from './sessions.js'
import { addressFor, newKey, stepOf } from './totp.js'
import type { Visitor } from './visitor.js'

const RECOVERY_CODES = 10
const START_MINUTES = 10

/** A code from an authenticator app, after the password. */
@Injectable()
export class SecondStep {
  constructor(
    private readonly proof: PasswordProof,
    private readonly prisma: PrismaService,
    private readonly sessions: Sessions,
    private readonly limit: LoginRateLimit,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
  ) {}

  /** The other half of a login. */
  async enter(half: SessionRow, code: string, visitor: Visitor): Promise<Login> {
    await this.check(half.user, code, visitor)
    // Two answers to one half login: only the first gets in.
    if (!(await this.sessions.end(half.id, half.userId))) throw new AppError('signed-out')
    await this.log.finished(half.id)
    return this.complete(half, visitor, half.stay)
  }

  /** From here on the login is whole. */
  async complete({ user }: Pick<SessionRow, 'user'>, visitor: Visitor, stay = false): Promise<Login> {
    const login = await this.whole(user, visitor, stay)
    await this.log.write(user.id, 'login', visitor)
    if (isServer() && !knownAs(visitor.cookies, user)) this.mailer.sendLater(user, 'newDevice', visitor.device, visitor.address)
    return login
  }
  private whole = async (user: { id: string; passwordHash: string | null; passwordMark: string | null; totpKey: string | null }, visitor: Visitor, stay: boolean): Promise<Login> => ({ ...(await this.sessions.open(user, visitor, { stay })), known: markKnown(visitor.cookies, user) })

  /** A key for the app. The one in use stays until the new one has shown that it works. */
  async start(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<NewSecondStepDto> {
    if (!session.next) await this.prove(session, password, code, visitor)
    const key = newKey()
    const { count } = await this.prisma.user.updateMany({ where: this.mayChange(session), data: { totpNext: seal(key, session.userId), totpNextUntil: new Date(Date.now() + START_MINUTES * 60_000) } })
    if (!count) throw new AppError('signed-out')
    return { key, address: addressFor(key, session.user.email ?? '') }
  }

  /** Half a login may only set up what is missing. It never replaces the phone of somebody who has one. */
  private mayChange = ({ userId, next }: SessionRow) => ({ id: userId, ...(next ? { totpKey: null } : {}) })

  /** Ends every other login: whoever had the old phone is out. */
  async confirm(session: SessionRow, code: string, visitor: Visitor): Promise<{ login: Login; codes: string[] }> {
    if (session.next && session.user.totpKey) throw new AppError('signed-out')
    const who = await this.count(session.user, visitor)
    const { totpNext, totpNextUntil } = await this.prisma.user.findUniqueOrThrow({ where: { id: session.userId }, select: { totpNext: true, totpNextUntil: true } })
    const key = totpNext && totpNextUntil && totpNextUntil.getTime() > Date.now() ? unseal(totpNext, session.userId) : null
    const step = key && stepOf(key, code.replace(/\s/g, ''), Date.now())
    if (!step) throw new AppError('phone-code-wrong')
    await this.limit.succeeded(who.what, who.address)
    const codes = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { ...this.mayChange(session), totpNext }, data: { totpKey: totpNext, totpLast: step, totpNext: null, totpNextUntil: null } })
      if (!count) throw new AppError('phone-code-wrong')
      await tx.session.deleteMany({ where: { userId: session.userId } })
      return this.replaceCodes(tx, session.userId)
    })
    await this.log.finished(session.id)
    await this.log.write(session.userId, 'second-step-on', visitor)
    this.mailer.sendLater(session.user, 'secondStepChanged')
    return { login: await this.whole({ ...session.user, totpKey: totpNext }, visitor, session.stay), codes }
  }

  async newCodes(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<string[]> {
    if (!session.user.totpKey) throw notFound()
    await this.prove(session, password, code, visitor)
    const codes = await this.prisma.$transaction((tx) => this.replaceCodes(tx, session.userId))
    await this.log.write(session.userId, 'new-codes', visitor)
    this.mailer.sendLater(session.user, 'newCodes')
    return codes
  }

  /** Only on the own computer. A server needs it. */
  async off(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<void> {
    if (isServer() || !session.user.totpKey) throw notFound()
    await this.prove(session, password, code, visitor)
    await removeSecondStep(this.prisma, session.userId)
    await this.log.write(session.userId, 'second-step-off', visitor)
  }

  /** Asked for again at an open screen before anything that changes who gets in. */
  async prove(session: SessionRow, password: string, code: string, visitor: Visitor) {
    const stored = await this.proof.check(session, password, visitor)
    if (session.user.totpKey) await this.check(session.user, code, visitor)
    return stored
  }

  /** A browser they have used before counts alone, so that somebody who knows the password cannot keep them out. */
  private async count(user: { id: string; passwordHash: string | null; passwordMark: string | null }, { cookies, address }: Visitor) {
    const known = knownAs(cookies, user)
    const who = { what: tries.secondStep(user.id, known), address: known ? null : address }
    if (!(await this.limit.attempt(who.what, who.address))) throw new AppError('too-many-attempts')
    return who
  }

  /** A code from the app or a recovery code. Either works once. */
  private async check(user: SessionRow['user'], typed: string, visitor: Visitor): Promise<void> {
    const who = await this.count(user, visitor)
    const digits = typed.replace(/\s/g, '')
    const isApp = /^\d{6}$/.test(digits)
    if (isApp ? await this.useStep(user, digits) : await this.useRecovery(user.id, typed)) {
      await this.limit.succeeded(who.what, who.address)
      if (isApp) return
      await this.log.write(user.id, 'recovery-code', visitor)
      return this.mailer.sendLater(user, 'recoveryCode', await this.codesLeft(user.id))
    }
    // Whoever gets this far had the right password.
    if (await this.limit.isUsedUp(who.what)) {
      // Always sent, and it says more than the one about an unfinished login, which is then not needed today.
      await this.log.mayTellAboutPassword(user.id)
      this.mailer.sendLater(user, 'wrongCodes')
    }
    await this.log.write(user.id, 'wrong-code', visitor)
    throw new AppError('phone-code-wrong')
  }
  private async useStep({ id, totpKey }: { id: string; totpKey: string | null }, code: string): Promise<boolean> {
    const key = totpKey && unseal(totpKey, id)
    const step = key && stepOf(key, code, Date.now())
    if (!step) return false
    // Nobody who looked over a shoulder can use it again, nor an older one. The key must still be the same.
    return (await this.prisma.user.updateMany({ where: { id, totpKey, OR: [{ totpLast: null }, { totpLast: { lt: step } }] }, data: { totpLast: step } })).count > 0
  }
  private async useRecovery(userId: string, typed: string): Promise<boolean> {
    return (await this.prisma.recoveryCode.deleteMany({ where: { userId, codeHash: { in: codeStamps('recovery', typed) } } })).count > 0
  }

  /** Those that still open. */
  codesLeft = (userId: string) => this.prisma.recoveryCode.count({ where: { userId, secret: { in: secretNames() } } })
  /** Some were made with a secret that has gone or is about to go. */
  hasOldCodes = async (userId: string) => (await this.prisma.recoveryCode.count({ where: { userId, secret: { not: secretName(currentSecret()) } } })) > 0

  private async replaceCodes(tx: Tx, userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODES }, newCode)
    await tx.recoveryCode.deleteMany({ where: { userId } })
    await tx.recoveryCode.createMany({ data: codes.map((code) => ({ userId, codeHash: codeStamp('recovery', code), secret: secretName(currentSecret()) })) })
    return codes
  }
}

/** Also for the command on the server, when the phone and the recovery codes are gone. */
export async function removeSecondStep(prisma: PrismaService, userId: string) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { totpKey: null, totpLast: null, totpNext: null, totpNextUntil: null } }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
    forgetTries(prisma, tries.secondStep(userId, null)),
  ])
}
