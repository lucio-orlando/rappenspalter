import { isIPv6 } from 'node:net'
import { Injectable } from '@nestjs/common'
import { PrismaService } from '../common/prisma.service.js'
import { stamp } from './secrets.js'

/** So many tries are free. Then there is a wait before each one, twice as long every time. In seconds. */
interface Pace { free: number; first: number; longest: number; forget: number }
/** Wrong passwords: 15 seconds, 30, and never more than 60, because somebody else in the same network may only have forgotten theirs. */
const LOGIN: Pace = { free: 5, first: 15, longest: 60, forget: 15 * 60 }
const ADDRESS: Pace = { ...LOGIN, free: 30 }
/** A code has only six digits. Whoever types one knows the password already, so longer waits hurt no strangers. */
const CODE: Pace = { free: 5, first: 60, longest: 3600, forget: 86_400 }
const RESET: Pace = { free: 3, first: 600, longest: 86_400, forget: 86_400 }
const ONCE_A_DAY: Pace = { free: 1, first: 86_400, longest: 86_400, forget: 86_400 }

/** From everywhere together: `most` at once, and a new one every so many seconds. Far more than one network can use up. */
interface Everywhere { most: number; every: number }
const LOGIN_EVERYWHERE: Everywhere = { most: 100, every: 9 }
const RESET_EVERYWHERE: Everywhere = { most: 15, every: 5760 }

/**
 * What is counted. With `everywhere`, each network has a count of its own, so that a stranger only slows down themselves.
 * Without it there is one count for this name, wherever the tries come from.
 */
export interface Counted { name: string; pace: Pace; everywhere?: Everywhere }

/** Nobody can read in the database what was typed. The kind keeps one count from standing in for another. */
const keyOf = (kind: 'email' | 'network' | 'everywhere' | 'address', value: string) => stamp(kind, value)

/** With IPv6, one home has more addresses than anybody could count. The first half names the home. */
export const networkOf = (address: string): string => networksOf(address)[0]!

/** The home, and with IPv6 also the block of up to 65,536 homes that one customer can get. */
export function networksOf(address: string): string[] {
  const plain = address.replace(/^::ffff:(?=\d+\.)/i, '')
  if (!isIPv6(plain)) return [plain]
  const [head = '', tail] = plain.toLowerCase().split('%')[0]!.split('::')
  const [front, back] = [head.split(':').filter(Boolean), (tail ?? '').split(':').filter(Boolean)]
  const groups = tail === undefined ? front : [...front, ...Array<string>(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back]
  const first = (n: number) => groups.slice(0, n).map((group) => Number.parseInt(group, 16).toString(16)).join(':')
  return [first(4), `${first(3)}::/48`]
}
/** A block may hold several people, so it gets a little more than one home. */
const paces = (address: string, pace: Pace) => networksOf(address).map((network, i) => [network, i ? { ...pace, free: pace.free * 2 } : pace] as const)

/** Slows guessing down. */
@Injectable()
export class LoginRateLimit {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Takes a place before the password is checked, and only a correct password gives it back.
   * Counting afterwards would let any number of guesses through that arrive together.
   * Without an address only the name counts: for browsers they have used before.
   */
  async attempt(what: Counted, address: string | null, now = Date.now()): Promise<boolean> {
    // Rows somebody else is using right now can wait for the next time.
    await this.prisma.$executeRaw`
      delete from "LoginTries" where "key" in (
        select "key" from "LoginTries" where "forget" <= ${new Date(now)} for update skip locked)`
    return this.prisma
      .$transaction(async (tx) => {
        // Each is one statement, so that tries arriving together line up behind each other. No row means: too early.
        const take = async (key: string, { free, first, longest, forget }: Pace) => {
          const taken = await tx.$executeRaw`
            insert into "LoginTries" as t ("key", "count", "last", "forget") values (${key}, 1, ${new Date(now)}, ${new Date(now + forget * 1000)})
            on conflict ("key") do update set "count" = t."count" + 1, "last" = excluded."last", "forget" = excluded."forget"
            where t."count" < ${free}
              or t."last" + make_interval(secs => least(${longest}::int, ${first}::int * power(2, least(t."count" - ${free}::int, 10)))) <= excluded."last"`
          if (!taken) throw new TooEarly()
        }
        // `last` is when all the places taken so far are free again. It moves on with every try, and never lies further ahead than there are places.
        const takeOneOf = async (key: string, { most, every }: Everywhere) => {
          const next = new Date(now + every * 1000)
          const taken = await tx.$executeRaw`
            insert into "LoginTries" as t ("key", "count", "last", "forget") values (${key}, 1, ${next}, ${next})
            on conflict ("key") do update set "last" = greatest(t."last", ${new Date(now)}) + make_interval(secs => ${every}::int), "forget" = greatest(t."last", ${new Date(now)}) + make_interval(secs => ${every}::int)
            where greatest(t."last", ${new Date(now)}) + make_interval(secs => ${every}::int) <= ${new Date(now + most * every * 1000)}`
          if (!taken) throw new TooEarly()
        }
        if (what.everywhere && address !== null) {
          for (const [network, pace] of paces(address, what.pace)) await take(keyOf('network', `${network}|${what.name}`), pace)
          await takeOneOf(keyOf('everywhere', what.name), what.everywhere)
        } else await take(keyOf('email', what.name), what.pace)
        if (address !== null) for (const [network, pace] of paces(address, ADDRESS)) await take(keyOf('address', network), pace)
        return true
      })
      .catch((error: unknown) => {
        if (error instanceof TooEarly) return false
        throw error
      })
  }

  /** Exactly the last free try was used now. Only for what has one count. */
  async isUsedUp({ name, pace }: Counted): Promise<boolean> {
    return (await this.prisma.loginTries.findUnique({ where: { key: keyOf('email', name) }, select: { count: true } }))?.count === pace.free
  }

  /** The same once it is used up. */
  async isOver({ name, pace }: Counted): Promise<boolean> {
    return ((await this.prisma.loginTries.findUnique({ where: { key: keyOf('email', name) }, select: { count: true } }))?.count ?? 0) >= pace.free
  }

  /** Nothing was tried after all. Only this one place comes back, not those before it. */
  async givenBack(what: Counted, address: string | null): Promise<void> {
    const networks = address === null ? [] : networksOf(address)
    const own = what.everywhere && address !== null ? networks.map((network) => keyOf('network', `${network}|${what.name}`)) : [keyOf('email', what.name)]
    await this.prisma.loginTries.updateMany({ where: { key: { in: [...own, ...networks.map((network) => keyOf('address', network))] }, count: { gt: 0 } }, data: { count: { decrement: 1 } } })
    if (what.everywhere && address !== null) await this.prisma.$executeRaw`update "LoginTries" set "last" = "last" - make_interval(secs => ${what.everywhere.every}::int) where "key" = ${keyOf('everywhere', what.name)}`
  }

  async succeeded(what: Counted, address: string | null): Promise<void> {
    const networks = address === null ? [] : networksOf(address)
    const own = what.everywhere && address !== null ? networks.map((network) => keyOf('network', `${network}|${what.name}`)) : [keyOf('email', what.name)]
    await this.prisma.loginTries.deleteMany({ where: { key: { in: own } } })
    if (address === null) return
    if (what.everywhere) await this.prisma.$executeRaw`update "LoginTries" set "last" = "last" - make_interval(secs => ${what.everywhere.every}::int) where "key" = ${keyOf('everywhere', what.name)}`
    await this.prisma.loginTries.updateMany({ where: { key: { in: networks.map((network) => keyOf('address', network)) }, count: { gt: 0 } }, data: { count: { decrement: 1 } } })
  }
}

/** Takes back the places before it when the next one has to wait. */
class TooEarly extends Error {}

/** Every kind has a beginning of its own, so that nobody can reach one through another. */
export const tries = {
  login: (email: string, known: string | null): Counted => (known ? { name: `login at ${known}`, pace: LOGIN } : { name: `login of ${email}`, pace: LOGIN, everywhere: LOGIN_EVERYWHERE }),
  password: (userId: string): Counted => ({ name: `password of ${userId}`, pace: LOGIN }),
  // One count for all networks: with one for each, somebody who has the password and many addresses could try too many of the million codes.
  secondStep: (userId: string, known: string | null): Counted => ({ name: `second step of ${userId}${known ? ` at ${known}` : ''}`, pace: CODE }),
  forgot: (email: string, known: string | null): Counted => (known ? { name: `link at ${known}`, pace: RESET } : { name: `link of ${email}`, pace: RESET, everywhere: RESET_EVERYWHERE }),
  reset: (address: string): Counted => ({ name: `reset from ${networkOf(address)}`, pace: LOGIN }),
  codes: (address: string): Counted => ({ name: `codes from ${networkOf(address)}`, pace: LOGIN }),
  /** Not a try, but counted the same way: at most one such mail a day. */
  /** Whoever chooses a new password because somebody was guessing codes gets new tries, but only once a day. */
  newTries: (userId: string): Counted => ({ name: `new tries for ${userId}`, pace: ONCE_A_DAY }),
  mail: (kind: string, userId: string): Counted => ({ name: `mail ${kind} to ${userId}`, pace: ONCE_A_DAY }),
}
export const forgetTries = (prisma: PrismaService, { name }: Counted) => prisma.loginTries.deleteMany({ where: { key: keyOf('email', name) } })
