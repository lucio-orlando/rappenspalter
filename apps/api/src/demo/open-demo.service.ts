import { randomUUID } from 'node:crypto'
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit, type Type } from '@nestjs/common'
import { ModuleRef } from '@nestjs/core'
import { type Counted, LoginRateLimit, networkOf } from '../auth/rate-limit.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { isOpenDemo } from '../common/settings.js'
import { DEMO_EMAILS, demoEmail } from './people.js'
import { clearAll, clearIn, seedDemo } from './seed.js'

const HOUR = 3_600_000
export const DEMO_HOURS = 24
/** More than a portfolio ever needs. Beyond it, the oldest makes room. */
const MOST = 150
/** Each takes a moment to furnish, one after the other. */
const LONGEST_LINE = 8
const newHouse = (address: string): Counted => ({ name: `demo for ${networkOf(address)}`, pace: { free: 5, first: 60, longest: 900, forget: 3600 } })

/**
 * The demo on the internet. Every visitor gets a household of their own, so nobody reads what a stranger typed,
 * and nobody can log somebody else out. It is gone after a day.
 */
@Injectable()
export class OpenDemo implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Demo')
  private timer?: NodeJS.Timeout
  private line: Promise<unknown> = Promise.resolve()
  private waiting = 0
  constructor(
    private readonly prisma: PrismaService,
    private readonly limit: LoginRateLimit,
    private readonly modules: ModuleRef,
  ) {}

  onModuleInit() {
    if (!isOpenDemo()) return
    this.timer = setInterval(() => void this.cleanUp().catch(() => this.log.error('Old households could not be removed')), HOUR).unref()
  }
  onModuleDestroy() {
    clearInterval(this.timer)
  }

  /** Lea or Marco in the household of this browser, or in a new one. */
  async enter(email: string, house: string | undefined, address: string) {
    const who = (Object.keys(DEMO_EMAILS) as (keyof typeof DEMO_EMAILS)[]).find((name) => DEMO_EMAILS[name] === email)
    if (!who) throw notFound()
    const find = (id: string) =>
      this.prisma.user.findFirst({ where: { email: demoEmail(who, id), household: { id, createdAt: { gt: this.oldest() } } }, select: { id: true, householdId: true, passwordHash: true, passwordMark: true } })
    const user = (house && (await find(house))) || (await find(await this.furnish(address)))
    if (!user) throw notFound()
    return user
  }

  private oldest = () => new Date(Date.now() - DEMO_HOURS * HOUR)

  private async furnish(address: string): Promise<string> {
    if (!(await this.limit.attempt(newHouse(address), null)) || this.waiting >= LONGEST_LINE) throw new AppError('too-many-attempts')
    this.waiting++
    const id = randomUUID()
    const work = this.line.then(async () => {
      try {
        // The services it needs live in modules that know nothing of this one.
        await seedDemo({ get: <T>(service: Type<T>) => this.modules.get(service, { strict: false }) }, { marcoIsDone: true, house: id })
        await this.cleanUp()
      } catch (error) {
        await clearAll(this.prisma, id)
        throw error
      }
    })
    this.line = work.catch(() => undefined)
    await work.finally(() => this.waiting--)
    return id
  }

  /** Only households that were made here: each person has an address with the id of the household in it. */
  async cleanUp(): Promise<void> {
    const houses = await this.prisma.household.findMany({ select: { id: true, createdAt: true, users: { select: { email: true } } }, orderBy: { createdAt: 'desc' } })
    const own = houses.filter(({ id, users }) => users.length > 0 && users.every(({ email }) => email?.endsWith(`+${id}@example.com`)))
    const old = own.filter(({ createdAt }, i) => i >= MOST || createdAt <= this.oldest())
    for (const { id } of old) await this.prisma.exclusively(id, (tx) => clearIn(tx, id))
  }
}
