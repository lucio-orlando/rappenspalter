import { Injectable, Logger } from '@nestjs/common'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { canMail, settings } from '../common/settings.js'
import { Mailer } from '../mail/mailer.js'
import { LoginLog } from './login-log.js'
import { hashPassword, newPassword, refuseWeak } from './passwords.js'
import { knownAs, markKnown } from './cookies.js'
import { forgetTries, LoginRateLimit, tries } from './rate-limit.js'
import { fingerprint, newToken } from './secrets.js'
import type { Visitor } from './visitor.js'

const MINUTES = 30

/** The secret stands behind the #, which browsers never send. So no log of any server can contain it. */
export async function newResetLink(prisma: PrismaService, userId: string): Promise<string> {
  const token = newToken()
  const data = { tokenHash: fingerprint(token), expires: new Date(Date.now() + MINUTES * 60_000) }
  await prisma.passwordReset.upsert({ where: { userId }, create: { userId, ...data }, update: data })
  return `${settings.origin()}/reset#${token}`
}

@Injectable()
export class PasswordResets {
  private readonly logger = new Logger('Reset')
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly log: LoginLog,
    private readonly mailer: Mailer,
  ) {}

  /** The answer, and how long it takes, is the same for people who do not live here. */
  async ask(emailInput: string, visitor: Visitor): Promise<void> {
    if (!canMail()) throw notFound()
    const email = emailInput.trim().toLowerCase()
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, email: true, language: true, passwordHash: true, passwordMark: true } })
    // Strangers who ask all the time must not keep people from their link.
    const known = knownAs(visitor.cookies, user)
    if (!(await this.limit.attempt(tries.forgot(email, known), known ? null : visitor.address))) throw new AppError('too-many-attempts')
    if (user?.passwordHash) void this.write(user, visitor).catch(() => this.logger.error('A link was not made'))
  }
  private async write(user: { id: string; email: string | null; language: string }, visitor: Visitor) {
    const link = await newResetLink(this.prisma, user.id)
    await this.log.write(user.id, 'reset-asked', visitor)
    this.mailer.sendLater(user, 'reset', link, MINUTES)
  }

  /**
   * Ends every login and opens none: the new password, and the second step, are asked for next.
   * Gives back a mark that helps with the password only, so that nobody who is guessing meanwhile can keep this person out.
   */
  async use(token: string, password: string, visitor: Visitor): Promise<string> {
    const who = tries.reset(visitor.address)
    if (!(await this.limit.attempt(who, visitor.address))) throw new AppError('too-many-attempts')
    const open = { tokenHash: fingerprint(token), expires: { gt: new Date() } }
    const found = await this.prisma.passwordReset.findFirst({ where: open, select: { user: { select: { id: true, name: true, email: true, language: true } } } })
    if (!found) throw new AppError('link-wrong')
    await this.limit.succeeded(who, visitor.address)
    const { user } = found
    await refuseWeak(password, user.name, user.email)
    const passwordHash = await hashPassword(password)
    await this.prisma.$transaction(async (tx) => {
      if (!(await tx.passwordReset.deleteMany({ where: open })).count) throw new AppError('link-wrong')
      await tx.user.update({ where: { id: user.id }, data: newPassword(passwordHash) })
      await tx.session.deleteMany({ where: { userId: user.id } })
    })
    // Not every time: whoever reads the mail could otherwise guess codes without an end.
    if (await this.limit.attempt(tries.newTries(user.id), null)) await forgetTries(this.prisma, tries.secondStep(user.id, null))
    await this.log.write(user.id, 'password-reset', visitor)
    this.mailer.sendLater(user, 'passwordChanged')
    return markKnown(visitor.cookies, { id: user.id, ...newPassword(passwordHash) }, true)
  }
}
