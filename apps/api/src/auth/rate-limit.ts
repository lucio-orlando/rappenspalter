import { createHmac } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { PrismaService } from '../common/prisma.service.js'
import { secret } from './session.js'

/** Tries are forgotten after this long without a new one. */
const MEMORY = 15 * 60_000
/** So many are free. Then there is a wait before each one: 15 seconds, 30, and never more than 60. */
const FREE_BY_EMAIL = 5
const FREE_BY_ADDRESS = 30
const FIRST_WAIT = 15
const LONGEST_WAIT = 60

/** Nobody can read in the database what was typed. */
const keyOf = (kind: 'email' | 'address', value: string) => createHmac('sha256', secret()).update(`${kind}:${value}`).digest('base64url')

/** Slows guessing down. It never locks anybody out, or one person could do that to the other on purpose. */
@Injectable()
export class LoginRateLimit {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Takes a place before the password is checked, and only a correct password gives it back.
   * Counting afterwards would let any number of guesses through that arrive together.
   */
  async attempt(email: string, address: string, now = Date.now()): Promise<boolean> {
    // Rows somebody else is using right now can wait for the next time.
    await this.prisma.$executeRaw`
      delete from "LoginTries" where "key" in (
        select "key" from "LoginTries" where "last" <= ${new Date(now - MEMORY)} for update skip locked)`
    return this.prisma
      .$transaction(async (tx) => {
        const take = async (key: string, free: number) => {
          // One statement, so that tries arriving together line up behind each other. No row means: too early.
          const taken = await tx.$executeRaw`
            insert into "LoginTries" as t ("key", "count", "last") values (${key}, 1, ${new Date(now)})
            on conflict ("key") do update set "count" = t."count" + 1, "last" = excluded."last"
            where t."count" < ${free}
              or t."last" + make_interval(secs => least(${LONGEST_WAIT}::int, ${FIRST_WAIT}::int * power(2, least(t."count" - ${free}::int, 10)))) <= excluded."last"`
          if (!taken) throw new TooEarly()
        }
        await take(keyOf('email', email), FREE_BY_EMAIL)
        await take(keyOf('address', address), FREE_BY_ADDRESS)
        return true
      })
      .catch((error: unknown) => {
        if (error instanceof TooEarly) return false
        throw error
      })
  }

  async succeeded(email: string, address: string): Promise<void> {
    await this.prisma.loginTries.deleteMany({ where: { key: keyOf('email', email) } })
    await this.prisma.loginTries.updateMany({ where: { key: keyOf('address', address), count: { gt: 0 } }, data: { count: { decrement: 1 } } })
  }
}

/** Takes back the place of the email when the address has to wait. */
class TooEarly extends Error {}
