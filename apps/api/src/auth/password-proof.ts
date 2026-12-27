import { Injectable } from '@nestjs/common'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { isServer } from '../common/settings.js'
import { Mailer } from '../mail/mailer.js'
import { LoginLog } from './login-log.js'
import { isPassword } from './passwords.js'
import { LoginRateLimit, tries } from './rate-limit.js'
import type { SessionRow } from './sessions.js'
import type { Visitor } from './visitor.js'

const MOST_WRONG = 5

/** An open screen is not enough to change how somebody gets in: the password is asked for again. */
@Injectable()
export class PasswordProof {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
  ) {}

  /** Gives back what is stored, so that a change can check that it is still the same. */
  async check({ id, userId, user }: SessionRow, password: string, visitor: Visitor): Promise<{ passwordHash: string | null; passwordMark: string | null }> {
    // Counted apart from the login, so that guessing here locks nobody out there.
    const { address } = visitor
    const who = tries.password(userId)
    if (!(await this.limit.attempt(who, address))) throw new AppError('too-many-attempts')
    const stored = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { passwordHash: true, passwordMark: true } })
    if (!(await isPassword(stored.passwordHash, password, 'known'))) {
      await this.log.write(userId, 'wrong-password', visitor)
      // Counted in the session, so that waiting in between does not help, and nobody ends the login of somebody else.
      await this.prisma.session.updateMany({ where: { id }, data: { wrongPasswords: { increment: 1 } } })
      // Its owner logs in again. Somebody who only found the screen open cannot.
      if ((await this.prisma.session.deleteMany({ where: { id, wrongPasswords: { gte: MOST_WRONG } } })).count) {
        await this.log.write(userId, 'session-ended', visitor)
        if (isServer() && (await this.limit.attempt(tries.mail('wrong passwords', userId), null))) this.mailer.sendLater(user, 'wrongPasswords', visitor.device, visitor.address)
      }
      throw new AppError('password-wrong')
    }
    await this.limit.succeeded(who, address)
    await this.prisma.session.updateMany({ where: { id, wrongPasswords: { gt: 0 } }, data: { wrongPasswords: 0 } })
    return stored
  }
}
