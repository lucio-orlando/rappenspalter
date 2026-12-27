import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import type { MeDto } from '@rappen/core'
import { Mailer } from '../mail/mailer.js'
import { PrismaService } from './prisma.service.js'
import { isServer } from './settings.js'

/** One is made every day. Two hours more, so that a slow one is no alarm. */
const LATE_HOURS = 26
const HOUR = 3_600_000
/** After a start the backup container makes one first. */
const FIRST_LOOK = HOUR / 6

/** Looks whether there is a fresh backup. It sees the time of the last good one, and never the files. */
@Injectable()
export class BackupWatch implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Backup')
  private timer?: NodeJS.Timeout
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: Mailer,
  ) {}

  onModuleInit() {
    const look = () => {
      this.timer = setTimeout(look, HOUR).unref()
      void this.check().catch(() => this.log.error('Nobody could look whether there is a backup'))
    }
    this.timer = setTimeout(look, FIRST_LOOK).unref()
  }
  onModuleDestroy() {
    clearTimeout(this.timer)
  }

  /** Null on the own computer, where nobody makes them. */
  async state(): Promise<MeDto['backup']> {
    if (!isServer()) return null
    const { since, lastGood } = await this.prisma.backupState.findUniqueOrThrow({ where: { id: 1 } })
    return { at: lastGood?.toISOString() ?? null, late: (lastGood ?? since).getTime() <= Date.now() - LATE_HOURS * HOUR }
  }

  /** One mail to each person when it is late, and the next only after a good one in between. */
  async check(): Promise<void> {
    if (!isServer()) return
    const limit = new Date(Date.now() - LATE_HOURS * HOUR)
    const told = await this.prisma.$executeRaw`
      update "BackupState" set "told" = ${new Date()}
      where coalesce("lastGood", "since") <= ${limit} and ("told" is null or "told" < "lastGood")`
    if (!told) return
    this.log.error(`No good backup for more than ${LATE_HOURS} hours`)
    for (const person of await this.prisma.user.findMany({ where: { passwordHash: { not: null } }, select: { email: true, language: true } })) this.mailer.sendLater(person, 'backupLate')
  }
}
