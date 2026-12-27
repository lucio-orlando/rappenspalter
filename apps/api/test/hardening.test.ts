import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

// What a security review found, each as a story.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text))); server.mailbox.mails.length = 0 })
afterEach(() => void vi.useRealTimers())

const eve = () => browser(world, { address: '198.51.100.66' })
const annasId = async () => (await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })).id
const tokens = () => server.mailbox.mails.flatMap((m) => /reset#([\w-]+)/.exec(m.text)?.[1] ?? [])

describe('a stranger who only wants to annoy', () => {
  it('cannot use up the tries of something else by typing its name as an email', async () => {
    const id = await annasId()
    for (const name of ['reset of anna@example.com', `second step of ${id}`, `password of ${id}`]) for (let i = 0; i < 5; i++) await eve().login('wrong', name)
    expect((await browser(world).post('/auth/forgot', { email: 'anna@example.com' })).status).toBe(204)
    expect((await house.anna.put('/auth/password', { current: GOOD, next: BETTER, code: house.nextCode() })).status).toBe(204)
    const phone = browser(world)
    await phone.login(BETTER)
    expect((await phone.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
  })

  it('does not keep out a known browser from the same network', async () => {
    for (let i = 0; i < 31; i++) await browser(world).login('wrong', `nobody${i}@example.com`)
    expect((await browser(world).login(GOOD)).status).toBe(429)
    expect((await house.anna.login(GOOD)).status).toBe(204)
    expect((await house.anna.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
  })

  it('does not keep out one known browser from another', async () => {
    const shared = browser(world)
    await shared.login(GOOD)
    await shared.post('/auth/code', { code: house.nextCode() })
    for (let i = 0; i < 6; i++) await shared.login('wrong')
    expect((await shared.login(GOOD)).status).toBe(429)
    expect((await house.anna.login(GOOD)).status).toBe(204)
  })

  it('cannot stop somebody at a known browser from asking for a link', async () => {
    for (let i = 0; i < 4; i++) await eve().post('/auth/forgot', { email: 'anna@example.com' })
    expect((await eve().post('/auth/forgot', { email: 'anna@example.com' })).status).toBe(429)
    expect((await house.anna.post('/auth/forgot', { email: 'anna@example.com' })).status).toBe(204)
  })

  it('does not push what matters out of the log', async () => {
    const id = await annasId()
    await world.prisma.loginEvent.createMany({ data: Array.from({ length: 400 }, (_, i) => ({ userId: id, kind: 'wrong-password', device: 'x', address: 'y', at: new Date(Date.now() + i) })) })
    await browser(world).login('wrong')
    await vi.waitFor(async () => expect(await world.prisma.loginEvent.count({ where: { userId: id, kind: 'wrong-password' } })).toBeLessThanOrEqual(100))
    const { events } = (await house.anna.get('/auth/safety')).body
    expect(events.some((e: any) => e.kind === 'second-step-on')).toBe(true)
    expect(events.length).toBeLessThanOrEqual(50)
  })
})

describe('somebody who knows the password', () => {
  it('cannot put their own phone in place of the one that is there', async () => {
    const id = await annasId()
    // A login from just before Anna had set up hers.
    const thief = eve()
    await world.prisma.user.update({ where: { id }, data: { totpKey: null } })
    await thief.login(GOOD)
    expect((await thief.get('/auth/session')).body.next).toBe('second-step')
    const { key } = (await thief.post('/auth/second-step/start')).body
    await world.prisma.user.update({ where: { id }, data: { totpKey: 'hers' } })
    const { codeAt } = await import('../src/auth/totp.js')
    expect((await thief.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })).status).toBe(401)
    expect((await thief.post('/auth/second-step/start')).status).toBe(401)
    expect((await world.prisma.user.findUniqueOrThrow({ where: { id } })).totpKey).toBe('hers')
  })

  it('is reported by mail after wrong codes, once, and keeps nobody else from typing theirs', async () => {
    const thief = eve()
    await thief.login(GOOD)
    for (let i = 0; i < 7; i++) await thief.post('/auth/code', { code: '000000' })
    await until(() => server.mailbox.mails.length > 0)
    await new Promise((r) => setTimeout(r, 200))
    expect(server.mailbox.mails).toHaveLength(1)
    expect(server.mailbox.mails[0]!.text).toMatch(/knows your password/)
    await house.anna.login(GOOD)
    expect((await house.anna.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
  })

  it('leaves no waiting time behind after a reset, and the browser of the reset is known', async () => {
    const thief = eve()
    await thief.login(GOOD)
    for (let i = 0; i < 6; i++) await thief.post('/auth/code', { code: '000000' })
    const phone = browser(world)
    await phone.post('/auth/forgot', { email: 'anna@example.com' })
    await until(() => tokens().length > 0)
    expect((await phone.post('/auth/reset', { token: tokens()[0], password: BETTER })).status).toBe(204)
    expect((await phone.get('/auth/session')).body.signedIn).toBe(false)
    for (let i = 0; i < 6; i++) await eve().login('wrong')
    expect((await phone.login(BETTER)).status).toBe(204)
    expect((await phone.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
  })

  it('counts as a new browser again after the password has changed', async () => {
    const thief = eve()
    await thief.login(GOOD)
    await thief.post('/auth/code', { code: house.nextCode() })
    await house.anna.put('/auth/password', { current: GOOD, next: BETTER, code: house.nextCode() })
    await until(() => server.mailbox.mails.some((m) => /password was changed/i.test(m.text)))
    server.mailbox.mails.length = 0
    await thief.login(BETTER)
    await thief.post('/auth/code', { code: house.codes[0] })
    await until(() => server.mailbox.mails.some((m) => /not used before/.test(m.text)))
  })
})

describe('at the same moment as a new password', () => {
  const reset = async (id: string) => {
    const { hash } = await import('@node-rs/argon2')
    await world.prisma.user.update({ where: { id }, data: { passwordHash: await hash(BETTER) } })
    await world.prisma.session.deleteMany({ where: { userId: id } })
  }
  it('no login with the old one gets through', async () => {
    const { Sessions } = await import('../src/auth/sessions.js')
    const { AuthService } = await import('../src/auth/auth.service.js')
    const sessions = world.app.get(Sessions, { strict: false }), auth = world.app.get(AuthService, { strict: false })
    const cookies = [...house.anna.jar].map(([k, v]) => `${k}=${v}`).join('; ')
    const before = (await sessions.find(cookies))!
    await reset(before.userId)
    const visitor = { address: '203.0.113.7', device: 'x', cookies }
    await expect(sessions.open(before.user, visitor)).rejects.toThrow()
    await expect(auth.changePassword(before, GOOD, 'eleven purple trams at midnight', house.nextCode(), visitor)).rejects.toThrow()
    expect(await world.prisma.session.count({ where: { userId: before.userId } })).toBe(0)
    expect((await browser(world).login(BETTER)).status).toBe(204)
  })
})

it('a stolen backup does not give away short codes to a fast computer', async () => {
  const { fingerprint, plainCode } = await import('../src/auth/secrets.js')
  const { code } = (await house.anna.post('/setup/invite')).body
  const everything = JSON.stringify([await world.prisma.user.findMany(), await world.prisma.recoveryCode.findMany()])
  for (const short of [code, ...house.codes]) expect(everything).not.toContain(fingerprint(plainCode(short)))
})

it('new recovery codes, and a recovery code as proof, are told by mail', async () => {
  expect((await house.anna.post('/auth/second-step/codes', { password: GOOD, code: house.codes[0] })).status).toBe(200)
  await until(() => server.mailbox.mails.some((m) => /recovery codes were made/.test(m.text)) && server.mailbox.mails.some((m) => /with one of your recovery codes|recovery code was used/i.test(m.text)))
  expect((await house.anna.get('/auth/safety')).body.events.map((e: any) => e.kind)).toContain('recovery-code')
})

it('a login does not go through when the phone was replaced after its code was checked', async () => {
  const { SecondStep } = await import('../src/auth/second-step.service.js')
  const user = await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
  // Checked with the old phone, and before the session opens, Anna has set up a new one and thrown everybody out.
  await world.prisma.user.update({ where: { id: user.id }, data: { totpKey: 'a new one' } })
  await world.prisma.session.deleteMany()
  const visitor = { address: '198.51.100.66', device: 'x', cookies: undefined }
  await expect(world.app.get(SecondStep, { strict: false }).complete({ user }, visitor)).rejects.toMatchObject({ code: 'signed-out' })
  expect(await world.prisma.session.count()).toBe(0)
})
