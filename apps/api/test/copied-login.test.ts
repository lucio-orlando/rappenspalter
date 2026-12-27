import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { annaMovesIn, type Browser, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

// A cookie that somebody has copied works elsewhere too. Nothing can prevent that, so it has to be seen.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>, phone: Browser
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
const mails = () => server.mailbox.mails.filter((m) => /another browser/.test(m.text))
beforeEach(async () => {
  server.mailbox.mails.length = 0
  house = await annaMovesIn(world)
  await until(() => server.mailbox.mails.length > 0)
  phone = browser(world)
  await phone.login(GOOD, 'anna@example.com', true)
  await phone.post('/auth/code', { code: house.nextCode() })
})
const EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0'
/** The same cookies in another browser. */
const copy = (from: Browser, where: { address?: string; agent?: string }) => {
  const thief = browser(world, where)
  for (const [name, value] of from.jar) thief.jar.set(name, value)
  return thief
}
const kinds = async () => (await house.anna.get('/auth/safety')).body.events.map((e: { kind: string }) => e.kind) as string[]
const long = async () => (await house.anna.get('/auth/safety')).body.sessions.find((s: { stay: boolean }) => s.stay)
const settle = () => new Promise((r) => setTimeout(r, 200))

it('shows when and from where each login was last used', async () => {
  expect(await long()).toMatchObject({ address: '203.0.113.7', seenAddress: '203.0.113.7', seenAt: expect.stringMatching(/^\d{4}-/) })
  // On the way: the same browser in another network is no event, only another address.
  await copy(phone, { address: '192.0.2.50' }).get('/auth/me')
  expect(await long()).toMatchObject({ address: '203.0.113.7', seenAddress: '192.0.2.50', seenDevice: 'Firefox, Linux' })
  await settle()
  expect(await kinds()).not.toContain('session-moved')
  expect(mails()).toHaveLength(0)
})

it('says so when a login suddenly comes from another browser, once', async () => {
  const thief = copy(phone, { address: '198.51.100.66', agent: EDGE })
  await Promise.all(Array.from({ length: 5 }, () => thief.get('/auth/me')))
  await until(() => mails().length > 0)
  for (let i = 0; i < 3; i++) { await phone.get('/auth/me'); await thief.get('/months') }
  await settle()
  expect((await house.anna.get('/auth/safety')).body.events.filter((e: { kind: string }) => e.kind === 'session-moved')).toEqual([expect.objectContaining({ address: '198.51.100.66', device: 'Edge, Windows' })])
  expect(mails().map((m) => m.to)).toEqual(['anna@example.com'])
  expect(mails()[0]!.text).toMatch(/Edge, Windows[^]*198\.51\.100\.66/)
  // A third browser is another event, and no second mail on the same day.
  await copy(phone, { address: '198.51.100.67', agent: 'curl/8' }).get('/auth/me')
  await vi.waitFor(async () => expect((await kinds()).filter((k) => k === 'session-moved')).toHaveLength(2))
  await settle()
  expect(mails()).toHaveLength(1)
})

it('writes down that a login was ended, and from where', async () => {
  const { id } = await long()
  expect((await house.anna.delete(`/auth/sessions/${id}`)).status).toBe(204)
  expect((await house.anna.get('/auth/safety')).body.events[0]).toMatchObject({ kind: 'session-ended', address: '203.0.113.7' })
  expect((await phone.get('/auth/me')).status).toBe(401)
})

it('writes the last use down at most once a minute', async () => {
  const seen = async () => (await world.prisma.session.findFirstOrThrow({ where: { stay: true } })).seenAt.getTime()
  await phone.get('/auth/me')
  const first = await seen()
  await phone.get('/auth/me')
  expect(await seen()).toBe(first)
  await world.prisma.session.updateMany({ data: { seenAt: new Date(Date.now() - 61_000) } })
  await phone.get('/auth/me')
  expect(await seen()).toBeGreaterThan(Date.now() - 5_000)
})
