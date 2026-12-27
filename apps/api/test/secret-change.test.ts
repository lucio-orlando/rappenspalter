import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { problemsWithSettings } from '../src/common/settings.js'
import { SERVER, annaMovesIn, BETTER, browser, GOOD, startServer, until, withEnv } from './server.js'
import type { World } from './world.js'

// The secret of a server can be replaced: slowly, so that nobody notices, or at once, so that nothing old opens anything.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
const NEW = '1f0c7be2935d48a6e7019c4db82f6a35ce71', restore: (() => void)[] = []
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => {
  server.mailbox.mails.length = 0
  house = await annaMovesIn(world)
  await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text)))
  server.mailbox.mails.length = 0
})
afterEach(() => { while (restore.length) restore.pop()!() })
const env = (values: Record<string, string>) => void restore.push(withEnv(values))
/** What the app does each time it starts. */
const starts = async () => {
  const { SecretChange } = await import('../src/auth/secret-change.js')
  await world.app.get(SecretChange, { strict: false }).onModuleInit()
}
/** As if enough time had gone by for another code. */
const phone = async () => {
  const { codeAt } = await import('../src/auth/totp.js')
  await world.prisma.user.updateMany({ data: { totpLast: null } })
  return codeAt(house.key, Date.now())
}
const me = async () => (await house.anna.get('/auth/me')).body

describe('a planned change of the secret', () => {
  it('interrupts nobody, and says that new recovery codes are needed', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body as { code: string }
    await starts()
    expect(await me()).toMatchObject({ oldCodes: false })
    env({ SESSION_SECRET: NEW, SESSION_SECRET_PREVIOUS: SERVER.SESSION_SECRET })
    await starts()

    // Who is logged in stays so. A known browser is still known: no mail, and its own count of tries.
    expect(await me()).toMatchObject({ oldCodes: true })
    expect((await house.anna.login(GOOD)).status).toBe(204)
    expect((await house.anna.post('/auth/code', { code: await phone() })).status).toBe(204)
    expect(server.mailbox.mails).toHaveLength(0)
    // A recovery code and an invitation from before.
    await house.anna.login(GOOD)
    expect((await house.anna.post('/auth/code', { code: house.codes[0] })).status).toBe(204)
    expect((await browser(world).post('/setup/join', { code, email: 'ben@example.com', password: BETTER })).status).toBe(204)
    expect((await house.anna.get('/auth/safety')).body.codesLeft).toBe(9)
  })

  it('leaves nothing behind that needs the old one, except recovery codes', async () => {
    await starts()
    env({ SESSION_SECRET: NEW, SESSION_SECRET_PREVIOUS: SERVER.SESSION_SECRET })
    await starts()
    await house.anna.login(GOOD)
    await house.anna.post('/auth/code', { code: await phone() })
    env({ SESSION_SECRET_PREVIOUS: '' })
    await starts()
    // The phone and the known browser go on.
    await house.anna.login(GOOD)
    expect((await house.anna.post('/auth/code', { code: await phone() })).status).toBe(204)
    expect(server.mailbox.mails).toHaveLength(0)
    expect(await me()).toMatchObject({ oldCodes: true })
    expect((await house.anna.get('/auth/safety')).body.codesLeft).toBe(0)
    await house.anna.login(GOOD)
    expect((await house.anna.post('/auth/code', { code: house.codes[1] })).status).toBe(400)
    expect((await house.anna.post('/auth/code', { code: await phone() })).status).toBe(204)
    expect((await house.anna.post('/auth/second-step/codes', { password: GOOD, code: await phone() })).status).toBe(200)
    expect(await me()).toMatchObject({ oldCodes: false })
  })

  it('knows the codes from before the app could tell them apart', async () => {
    await world.prisma.recoveryCode.updateMany({ data: { secret: null } })
    env({ SESSION_SECRET: NEW, SESSION_SECRET_PREVIOUS: SERVER.SESSION_SECRET })
    await starts()
    expect(await me()).toMatchObject({ oldCodes: true })
    expect((await house.anna.get('/auth/safety')).body.codesLeft).toBe(10)
  })

  it('also moves a phone key that is just being set up', async () => {
    const { key } = (await house.anna.post('/auth/second-step/start', { password: GOOD, code: await phone() })).body as { key: string }
    env({ SESSION_SECRET: NEW, SESSION_SECRET_PREVIOUS: SERVER.SESSION_SECRET })
    await starts()
    env({ SESSION_SECRET_PREVIOUS: '' })
    const { codeAt } = await import('../src/auth/totp.js')
    expect((await house.anna.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })).status).toBe(200)
  })

  it('does not start with an old secret that is weak or the same', () => {
    expect(problemsWithSettings()).toEqual([])
    for (const previous of ['short', SERVER.SESSION_SECRET]) {
      env({ SESSION_SECRET_PREVIOUS: previous })
      expect(problemsWithSettings().join()).toContain('SESSION_SECRET_PREVIOUS')
    }
  })
})

describe('after a break-in', () => {
  it('nothing old opens anything, and both begin with a link', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body as { code: string }
    await world.prisma.passwordReset.create({ data: { user: { connect: { email: 'anna@example.com' } }, tokenHash: 'x', expires: new Date(Date.now() + 60_000) } })
    const { startAnew } = await import('../src/auth/start-anew.js')
    const links = await startAnew(world.prisma)
    expect(links.map((l) => l.email)).toEqual(['anna@example.com'])
    expect((await house.anna.get('/auth/me')).status).toBe(401)
    expect((await house.anna.login(GOOD)).status).toBe(401)
    expect((await browser(world).post('/setup/join', { code, email: 'eve@example.com', password: BETTER })).status).toBe(400)
    expect(await world.prisma.recoveryCode.count()).toBe(0)
    expect(await world.prisma.session.count()).toBe(0)

    const token = links[0]!.link.split('#')[1]
    const anna = browser(world)
    expect((await anna.post('/auth/reset', { token, password: BETTER })).status).toBe(204)
    expect((await anna.login(BETTER)).status).toBe(204)
    expect((await anna.get('/auth/session')).body).toEqual({ signedIn: false, next: 'second-step' })
    // The place of the partner is still free, and only for somebody with a new code.
    expect(await world.prisma.user.count({ where: { passwordHash: null, inviteHash: null } })).toBe(1)
  })
})
