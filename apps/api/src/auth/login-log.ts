import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import type { LoginEventKind } from '@rappen/core'
import { PrismaService } from '../common/prisma.service.js'
import type { Visitor } from './visitor.js'

const DAYS = 90
/** Somebody who keeps guessing must not fill the disk. */
const MOST = 300

/** What happened to a login. Holds no passwords and no codes. */
@Injectable()
export class LoginLog implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Login')
  private daily?: NodeJS.Timeout
  constructor(private readonly prisma: PrismaService) {}

  /** Also when nobody logs in for months. */
  onModuleInit() {
    const tidy = () => void this.forgetOld().catch(() => this.log.error('Old events were not deleted'))
    tidy()
    this.daily = setInterval(tidy, 86_400_000).unref()
  }
  onModuleDestroy() {
    clearInterval(this.daily)
  }
  private forgetOld = () => this.prisma.loginEvent.deleteMany({ where: { at: { lt: new Date(Date.now() - DAYS * 86_400_000) } } })

  async write(userId: string, kind: LoginEventKind, { address, device }: Pick<Visitor, 'address' | 'device'>) {
    const now = Date.now()
    // Also for the log of the server, so that a guard like fail2ban can see it. No name and no email.
    if (kind === 'wrong-password' || kind === 'wrong-code') this.log.warn(`${kind} from ${address}`)
    await this.prisma.loginEvent.create({ data: { userId, kind, device, address, at: new Date(now) } })
    await this.forgetOld()
    const [oldest] = await this.prisma.loginEvent.findMany({ where: { userId }, orderBy: { at: 'desc' }, skip: MOST, take: 1, select: { at: true } })
    if (oldest) await this.prisma.loginEvent.deleteMany({ where: { userId, at: { lte: oldest.at } } })
  }

  /** Does not wait, so that nobody can tell from the time whether a person exists. */
  writeLater(userId: string, kind: LoginEventKind, visitor: Visitor) {
    void this.write(userId, kind, visitor).catch(() => this.log.error('An event was not written down'))
  }

  latest = (userId: string) => this.prisma.loginEvent.findMany({ where: { userId }, orderBy: { at: 'desc' }, take: 50, select: { id: true, at: true, kind: true, device: true, address: true } })
}
