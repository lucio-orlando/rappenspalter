import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginRateLimit, tries } from '../src/auth/rate-limit.js'
import { annaMovesIn, browser, startServer, until } from './server.js'
import type { World } from './world.js'

// How much a stranger can slow down others, and how often anybody can guess. With a clock that is told what time it is.
let server: Awaited<ReturnType<typeof startServer>>, world: World, limit: LoginRateLimit
beforeAll(async () => { server = await startServer(); world = server.world; limit = new LoginRateLimit(world.prisma) })
afterAll(() => server.stop())
beforeEach(() => world.forgetTries())
afterEach(() => void vi.useRealTimers())

const START = Date.UTC(2026, 0, 1), SECOND = 1000, MINUTE = 60 * SECOND, DAY = 1440 * MINUTE
const OWNER = '203.0.113.7', STRANGER = '198.51.100.66'
const login = tries.login('anna@example.com', null), link = tries.forgot('anna@example.com', null)

describe('one stranger who never stops', () => {
  it('does not slow down the login of somebody at another address', async () => {
    let [mine, theirs] = [0, 0]
    for (let second = 0; second < 20 * 60; second++) {
      const now = START + second * SECOND
      if (await limit.attempt(login, STRANGER, now)) theirs++
      if (second % 13 !== 5) continue
      if (await limit.attempt(login, OWNER, now)) { mine++; await limit.succeeded(login, OWNER) }
    }
    expect(mine).toBe(Math.ceil((20 * 60 - 5) / 13))
    // And gets nowhere: five tries, then one a minute.
    expect(theirs).toBeLessThan(30)
  })

  it('does not do so in the long run either, when nothing is ever forgotten', async () => {
    let theirs = 0
    for (let minute = 0; minute < 600; minute++) if (await limit.attempt(login, STRANGER, START + minute * MINUTE)) theirs++
    expect(theirs).toBeGreaterThan(500)
    for (let i = 0; i < 5; i++) expect(await limit.attempt(login, OWNER, START + 600 * MINUTE + i * SECOND)).toBe(true)
  })

  it('does not stop the links for a new password', async () => {
    let theirs = 0
    const mine: boolean[] = []
    for (let step = 0; step < 1440; step++) {
      const now = START + step * MINUTE
      if (await limit.attempt(link, STRANGER, now)) theirs++
      if (step % 400 === 399) mine.push(await limit.attempt(link, OWNER, now + SECOND))
    }
    expect(mine).toEqual([true, true, true])
    expect(theirs).toBeLessThan(12)
  })

  it('does not get further with a whole house full of IPv6 addresses', async () => {
    let theirs = 0
    for (let second = 0; second < 15 * 60; second++) if (await limit.attempt(login, `2001:db8:1:${(second % 65_536).toString(16)}::1`, START + second * SECOND)) theirs++
    expect(theirs).toBeLessThan(50)
    expect(await limit.attempt(login, OWNER, START + 15 * MINUTE)).toBe(true)
  })
})

describe('guessing from everywhere', () => {
  const from = (i: number) => `100.${64 + (i >> 16)}.${(i >> 8) & 255}.${i & 255}`

  it('stays hopeless: a hundred tries, then one every nine seconds, however many addresses there are', async () => {
    let theirs = 0
    for (let i = 0; i < 3600; i++) if (await limit.attempt(login, from(i), START + i * 500)) theirs++
    // Half an hour: the first hundred, and 200 more.
    expect(theirs).toBeGreaterThan(250)
    expect(theirs).toBeLessThanOrEqual(301)
  })

  it('lets no more through when all of them come at once', async () => {
    const answers = await Promise.all(Array.from({ length: 150 }, (_, i) => limit.attempt(login, from(i), START)))
    expect(answers.filter(Boolean)).toHaveLength(100)
  }, 60_000)

  it('fills no mailbox: a limited number of links for each person and day', async () => {
    let links = 0
    for (let i = 0; i < 1440; i++) if (await limit.attempt(link, from(i), START + i * MINUTE)) links++
    expect(links).toBeLessThanOrEqual(30)
    // The next day there are new ones.
    expect(await limit.attempt(link, OWNER, START + 2 * DAY)).toBe(true)
  })
})

it('counts are for one purpose: a strange email cannot reach those of somebody else', async () => {
  for (const name of [`anna@example.com from ${OWNER}`, `${OWNER}|login of anna@example.com`, `anna@example.com|${OWNER}`]) for (let i = 0; i < 6; i++) await limit.attempt(tries.login(name, null), STRANGER, START)
  for (let i = 0; i < 5; i++) expect(await limit.attempt(login, OWNER, START)).toBe(true)
  expect(await limit.attempt(login, OWNER, START)).toBe(false)
})

it('a link that a stranger asks for all the time still comes to somebody in a new browser', async () => {
  await annaMovesIn(world)
  await until(() => server.mailbox.mails.length > 0)
  for (let i = 0; i < 6; i++) await browser(world, { address: STRANGER }).post('/auth/forgot', { email: 'anna@example.com' })
  expect((await browser(world).post('/auth/forgot', { email: 'anna@example.com' })).status).toBe(204)
  for (let i = 0; i < 8; i++) await browser(world, { address: STRANGER }).login('wrong')
  expect((await browser(world).login('violet tractor sings 88 waltzes')).status).toBe(204)
})
