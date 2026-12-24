import { isIPv6 } from 'node:net'
import { Injectable } from '@nestjs/common'
import { PrismaService } from '../common/prisma.service.js'
import { stamp } from './secrets.js'

/** So many tries are free. Then there is a wait before each one, twice as long every time. In seconds. */
interface Pace { free: number; first: number; longest: number; forget: number }
/** Wrong passwords: 15 seconds, 30, and never more than 60, or one person could lock the other out on purpose. */
const LOGIN: Pace = { free: 5, first: 15, longest: 60, forget: 15 * 60 }
const ADDRESS: Pace = { ...LOGIN, free: 30 }
/** A code has only six digits. Whoever types one knows the password already, so longer waits hurt no strangers. */
export const CODE: Pace = { free: 5, first: 60, longest: 3600, forget: 86_400 }
export const RESET: Pace = { free: 3, first: 300, longest: 3600, forget: 86_400 }

/** Nobody can read in the database what was typed. */
const keyOf = (kind: 'email' | 'address', value: string) => stamp(kind, value)

/** With IPv6, one home has more addresses than anybody could count. The first half names the home. */
export function networkOf(address: string): string {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '')
  if (!isIPv6(plain)) return plain
  const [head = '', tail] = plain.toLowerCase().split('%')[0]!.split('::')
  const [front, back] = [head.split(':').filter(Boolean), (tail ?? '').split(':').filter(Boolean)]
  const groups = tail === undefined ? front : [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back]
  return groups.slice(0, 4).map((group) => Number.parseInt(group, 16).toString(16)).join(':')
}

/** Slows guessing down. */
@Injectable()
export class LoginRateLimit {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Takes a place before the password is checked, and only a correct password gives it back.
   * Counting afterwards would let any number of guesses through that arrive together.
   * Without an address only the person counts: for browsers they have used before.
   */
  async attempt(who: string, address: string | null, now = Date.now(), pace = LOGIN): Promise<boolean> {
    // Rows somebody else is using right now can wait for the next time.
    await this.prisma.$executeRaw`
      delete from "LoginTries" where "key" in (
        select "key" from "LoginTries" where "forget" <= ${new Date(now)} for update skip locked)`
    return this.prisma
      .$transaction(async (tx) => {
        const take = async (key: string, { free, first, longest, forget }: Pace) => {
          // One statement, so that tries arriving together line up behind each other. No row means: too early.
          const taken = await tx.$executeRaw`
            insert into "LoginTries" as t ("key", "count", "last", "forget") values (${key}, 1, ${new Date(now)}, ${new Date(now + forget * 1000)})
            on conflict ("key") do update set "count" = t."count" + 1, "last" = excluded."last", "forget" = excluded."forget"
            where t."count" < ${free}
              or t."last" + make_interval(secs => least(${longest}::int, ${first}::int * power(2, least(t."count" - ${free}::int, 10)))) <= excluded."last"`
          if (!taken) throw new TooEarly()
        }
        await take(keyOf('email', who), pace)
        if (address !== null) await take(keyOf('address', networkOf(address)), ADDRESS)
        return true
      })
      .catch((error: unknown) => {
        if (error instanceof TooEarly) return false
        throw error
      })
  }

  /** Exactly the last free try was used now. */
  async isUsedUp(who: string, { free } = LOGIN): Promise<boolean> {
    return (await this.prisma.loginTries.findUnique({ where: { key: keyOf('email', who) }, select: { count: true } }))?.count === free
  }

  async succeeded(who: string, address: string | null): Promise<void> {
    await this.prisma.loginTries.deleteMany({ where: { key: keyOf('email', who) } })
    if (address === null) return
    await this.prisma.loginTries.updateMany({ where: { key: keyOf('address', networkOf(address)), count: { gt: 0 } }, data: { count: { decrement: 1 } } })
  }
}

/** Takes back the place of the email when the address has to wait. */
class TooEarly extends Error {}

/** What is counted. Every kind has a beginning of its own, so that nobody can reach one through another. */
export const tries = {
  login: (email: string, known: string | null) => (known ? `login at ${known}` : `login of ${email}`),
  password: (userId: string) => `password of ${userId}`,
  secondStep: (userId: string, known: string | null) => `second step of ${userId}${known ? ` at ${known}` : ''}`,
  forgot: (email: string, known: string | null) => (known ? `link at ${known}` : `link of ${email}`),
  reset: (address: string) => `reset from ${networkOf(address)}`,
  codes: (address: string) => `codes from ${networkOf(address)}`,
}
export const forgetTries = (prisma: PrismaService, who: string) => prisma.loginTries.deleteMany({ where: { key: keyOf('email', who) } })
