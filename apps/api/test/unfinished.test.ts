import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { hash } from '@node-rs/argon2'
import { LoginLog } from '../src/auth/login-log.js'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

// Somebody has the password and stops there. That is the moment to say so.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text))); server.mailbox.mails.length = 0 })
afterEach(() => void vi.useRealTimers())

const eve = () => browser(world, { address: '198.51.100.66' })
/** Time goes by, and the app looks after its unfinished logins as it does every minute. */
const minutesPass = async (minutes: number) => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 })
  await world.app.get(LoginLog, { strict: false }).reportUnfinished()
  await new Promise((r) => setTimeout(r, 150))
}
const kinds = async () => (await world.prisma.loginEvent.findMany({ where: { user: { name: 'Anna' }, OR: [{ hiddenUntil: null }, { hiddenUntil: { lte: new Date() } }] }, orderBy: { at: 'asc' } })).map((e) => e.kind)
const known = () => server.mailbox.mails.filter((m) => /typed your password correctly/.test(m.text))

describe('a right password without the code', () => {
  it('shows up after ten minutes, with one mail', async () => {
    expect((await eve().login(GOOD)).status).toBe(204)
    expect(await kinds()).not.toContain('password-only')
    await minutesPass(9)
    expect(await kinds()).not.toContain('password-only')
    expect(known()).toHaveLength(0)
    await minutesPass(2)
    expect(await kinds()).toContain('password-only')
    expect(known().map((m) => m.to)).toEqual(['anna@example.com'])
    expect(known()[0]!.text).toContain('198.51.100.66')
    // A new session, because hers has been idle for too long.
    await house.anna.login(GOOD)
    await house.anna.post('/auth/code', { code: house.nextCode() })
    expect((await house.anna.get('/auth/safety')).body.events).toContainEqual(expect.objectContaining({ kind: 'password-only', address: '198.51.100.66' }))
  })

  it('leaves no trace when the login is finished in time', async () => {
    const phone = browser(world)
    await phone.login(GOOD)
    await phone.post('/auth/code', { code: house.nextCode() })
    await minutesPass(11)
    expect(await kinds()).toEqual(['second-step-on', 'login'])
    expect(known()).toHaveLength(0)
  })

  it('cannot be wiped away by leaving, nor by a new password', async () => {
    const thief = eve()
    await thief.login(GOOD)
    await thief.post('/auth/leave')
    await house.anna.put('/auth/password', { current: GOOD, next: BETTER, code: house.nextCode() })
    await minutesPass(11)
    expect(await kinds()).toContain('password-only')
  })

  it('sends one mail a day, however often it happens', async () => {
    for (let i = 0; i < 4; i++) { await eve().login(GOOD); await minutesPass(11) }
    expect(known()).toHaveLength(1)
    expect((await kinds()).filter((k) => k === 'password-only')).toHaveLength(4)
    await eve().login(GOOD)
    await minutesPass(24 * 60)
    expect(known()).toHaveLength(2)
  })

  it('sends none for a browser they have used before', async () => {
    await house.anna.login(GOOD)
    await minutesPass(11)
    expect(await kinds()).toContain('password-only')
    expect(known()).toHaveLength(0)
  })

  it('does not send a second mail after the one about wrong codes', async () => {
    const thief = eve()
    await thief.login(GOOD)
    for (let i = 0; i < 5; i++) await thief.post('/auth/code', { code: '000000' })
    await until(() => server.mailbox.mails.length > 0)
    await minutesPass(11)
    expect(server.mailbox.mails).toHaveLength(1)
  })

  it('does not push out what matters, however often it is repeated', async () => {
    const { id } = await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
    await world.prisma.loginEvent.createMany({ data: Array.from({ length: 400 }, (_, i) => ({ userId: id, kind: 'password-only', device: 'x', address: 'y', at: new Date(Date.now() + i) })) })
    await eve().login('wrong')
    await vi.waitFor(async () => expect(await kinds()).toContain('wrong-password'))
    await eve().login(GOOD)
    expect(await world.prisma.loginEvent.count({ where: { userId: id, kind: 'password-only' } })).toBeLessThanOrEqual(100)
    expect(await kinds()).toEqual(expect.arrayContaining(['second-step-on', 'wrong-password']))
  })
})

it('a right password from before the move is told at once, once a day by mail', async () => {
  await world.prisma.user.updateMany({ where: { name: 'Anna' }, data: { passwordHash: await hash('passwort12') } })
  for (let i = 0; i < 3; i++) expect((await eve().login('passwort12')).body).toEqual({ code: 'password-outdated' })
  await until(() => known().length > 0)
  await vi.waitFor(async () => expect((await kinds()).filter((k) => k === 'password-outdated')).toHaveLength(3))
  await new Promise((r) => setTimeout(r, 150))
  expect(known()).toHaveLength(1)
})
