import { Injectable } from '@nestjs/common'
import type { NewSecondStepDto } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import { isServer } from '../common/settings.js'
import { Mailer } from '../mail/mailer.js'
import { isKnown, type Login, markKnown } from './cookies.js'
import { LoginLog } from './login-log.js'
import { isPassword } from './passwords.js'
import { CODE, LoginRateLimit } from './rate-limit.js'
import { fingerprint, newCode, plainCode, seal, unseal } from './secrets.js'
import { type SessionRow, Sessions } from './sessions.js'
import { addressFor, newKey, stepOf } from './totp.js'
import type { Visitor } from './visitor.js'

const RECOVERY_CODES = 10
const START_MINUTES = 10

/** A code from an authenticator app, after the password. */
@Injectable()
export class SecondStep {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: Sessions,
    private readonly limit: LoginRateLimit,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
  ) {}

  /** The other half of a login. */
  async enter(half: SessionRow, code: string, visitor: Visitor): Promise<Login> {
    const how = await this.check(half.user, code, visitor)
    // Two answers to one half login: only the first gets in.
    if (!(await this.sessions.end(half.id, half.userId))) throw new AppError('signed-out')
    if (how === 'recovery') {
      await this.log.write(half.userId, 'recovery-code', visitor)
      this.mailer.sendLater(half.user, 'recoveryCode', await this.prisma.recoveryCode.count({ where: { userId: half.userId } }))
    }
    return this.complete(half, visitor, half.stay)
  }

  /** From here on the login is whole. */
  async complete({ user }: Pick<SessionRow, 'user'>, visitor: Visitor, stay = false): Promise<Login> {
    await this.log.write(user.id, 'login', visitor)
    if (isServer() && !isKnown(visitor.cookies, user.id)) this.mailer.sendLater(user, 'newDevice', visitor.device, visitor.address)
    return this.whole(user.id, visitor, stay)
  }
  private whole = async (userId: string, visitor: Visitor, stay: boolean): Promise<Login> => ({ ...(await this.sessions.open(userId, visitor, { stay })), known: markKnown(visitor.cookies, userId) })

  /** A key for the app. The one in use stays until the new one has shown that it works. */
  async start(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<NewSecondStepDto> {
    if (!session.next) await this.prove(session, password, code, visitor)
    const key = newKey()
    await this.prisma.user.update({ where: { id: session.userId }, data: { totpNext: seal(key, session.userId), totpNextUntil: new Date(Date.now() + START_MINUTES * 60_000) } })
    return { key, address: addressFor(key, session.user.email ?? '') }
  }

  /** Ends every other login: whoever had the old phone is out. */
  async confirm(session: SessionRow, code: string, visitor: Visitor): Promise<{ login: Login; codes: string[] }> {
    await this.count(session.userId, visitor)
    const { totpNext, totpNextUntil } = await this.prisma.user.findUniqueOrThrow({ where: { id: session.userId }, select: { totpNext: true, totpNextUntil: true } })
    const key = totpNext && totpNextUntil && totpNextUntil.getTime() > Date.now() ? unseal(totpNext, session.userId) : null
    const step = key && stepOf(key, code.replace(/\s/g, ''), Date.now())
    if (!step) throw new AppError('code-wrong')
    await this.limit.succeeded(this.who(session.userId), visitor.address)
    const codes = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: session.userId, totpNext }, data: { totpKey: totpNext, totpLast: step, totpNext: null, totpNextUntil: null } })
      if (!count) throw new AppError('code-wrong')
      await tx.session.deleteMany({ where: { userId: session.userId } })
      return this.replaceCodes(tx, session.userId)
    })
    await this.log.write(session.userId, 'second-step-on', visitor)
    this.mailer.sendLater(session.user, 'secondStepChanged')
    return { login: await this.whole(session.userId, visitor, session.stay), codes }
  }

  async newCodes(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<string[]> {
    if (!session.user.totpKey) throw notFound()
    await this.prove(session, password, code, visitor)
    const codes = await this.prisma.$transaction((tx) => this.replaceCodes(tx, session.userId))
    await this.log.write(session.userId, 'new-codes', visitor)
    return codes
  }

  /** Only on the own computer. A server needs it. */
  async off(session: SessionRow, password: string, code: string, visitor: Visitor): Promise<void> {
    if (isServer() || !session.user.totpKey) throw notFound()
    await this.prove(session, password, code, visitor)
    await removeSecondStep(this.prisma, session.userId)
    await this.log.write(session.userId, 'second-step-off', visitor)
  }

  /** An open screen is not enough to change how somebody gets in. */
  private async prove(session: SessionRow, password: string, code: string, visitor: Visitor) {
    const who = `password of ${session.userId}`
    if (!(await this.limit.attempt(who, visitor.address))) throw new AppError('too-many-attempts')
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({ where: { id: session.userId }, select: { passwordHash: true } })
    if (!(await isPassword(passwordHash, password))) throw new AppError('password-wrong')
    await this.limit.succeeded(who, visitor.address)
    if (session.user.totpKey) await this.check(session.user, code, visitor)
  }

  private who = (userId: string) => `second step of ${userId}`
  private async count(userId: string, visitor: Visitor) {
    if (!(await this.limit.attempt(this.who(userId), visitor.address, Date.now(), CODE))) throw new AppError('too-many-attempts')
  }

  /** A code from the app or a recovery code. Either works once. */
  private async check(user: { id: string; totpKey: string | null }, typed: string, visitor: Visitor): Promise<'app' | 'recovery'> {
    await this.count(user.id, visitor)
    const digits = typed.replace(/\s/g, '')
    const isApp = /^\d{6}$/.test(digits)
    if (isApp ? await this.useStep(user, digits) : await this.useRecovery(user.id, typed)) {
      await this.limit.succeeded(this.who(user.id), visitor.address)
      return isApp ? 'app' : 'recovery'
    }
    await this.log.write(user.id, 'wrong-code', visitor)
    throw new AppError('code-wrong')
  }
  private async useStep({ id, totpKey }: { id: string; totpKey: string | null }, code: string): Promise<boolean> {
    const key = totpKey && unseal(totpKey, id)
    const step = key && stepOf(key, code, Date.now())
    if (!step) return false
    // Nobody who looked over a shoulder can use it again, nor an older one. The key must still be the same.
    return (await this.prisma.user.updateMany({ where: { id, totpKey, OR: [{ totpLast: null }, { totpLast: { lt: step } }] }, data: { totpLast: step } })).count > 0
  }
  private async useRecovery(userId: string, typed: string): Promise<boolean> {
    return (await this.prisma.recoveryCode.deleteMany({ where: { userId, codeHash: fingerprint(plainCode(typed)) } })).count > 0
  }

  private async replaceCodes(tx: Tx, userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODES }, newCode)
    await tx.recoveryCode.deleteMany({ where: { userId } })
    await tx.recoveryCode.createMany({ data: codes.map((code) => ({ userId, codeHash: fingerprint(plainCode(code)) })) })
    return codes
  }
}

/** Also for the command on the server, when the phone and the recovery codes are gone. */
export async function removeSecondStep(prisma: PrismaService, userId: string) {
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { totpKey: null, totpLast: null, totpNext: null, totpNextUntil: null } }),
    prisma.recoveryCode.deleteMany({ where: { userId } }),
  ])
}
