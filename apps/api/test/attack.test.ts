import { hash, verify } from '@node-rs/argon2'
import { Logger } from '@nestjs/common'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

// What a stranger to the code found when they attacked it, each as a story.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.length > 0); server.mailbox.mails.length = 0 })
afterEach(() => void vi.restoreAllMocks())
const annaRow = () => world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
const kinds = async () => (await world.prisma.loginEvent.findMany({ orderBy: { at: 'asc' } })).map((e) => e.kind)

describe('somebody who reads the mail, but has no phone', () => {
  it('gets no new tries at the code with every new password', async () => {
    const eve = browser(world, { address: '198.51.100.66' })
    let checked = 0
    for (let round = 0; round < 8; round++) {
      const { newResetLink } = await import('../src/auth/password-reset.service.js')
      const token = (await newResetLink(world.prisma, (await annaRow()).id)).split('#')[1]
      const password = round % 2 ? GOOD : BETTER
      expect((await eve.post('/auth/reset', { token, password })).status).toBe(204)
      expect((await eve.login(password)).status).toBe(204)
      for (let i = 0; i < 6; i++) if ((await eve.post('/auth/code', { code: '000000' })).status === 400) checked++
    }
    // Five, and five more once a day for whoever chooses a new password because somebody was guessing.
    expect(checked).toBeLessThanOrEqual(10)
  })

  it('gets no more links by using them', async () => {
    const eve = browser(world, { address: '198.51.100.66' })
    let links = 0
    for (let round = 0; round < 8; round++) {
      server.mailbox.mails.length = 0
      if ((await eve.post('/auth/forgot', { email: 'anna@example.com' })).status !== 204) continue
      links++
      await until(() => server.mailbox.mails.some((m) => /reset#/.test(m.text)))
      const token = /reset#([\w-]+)/.exec(server.mailbox.mails.find((m) => /reset#/.test(m.text))!.text)![1]
      await eve.post('/auth/reset', { token, password: round % 2 ? GOOD : BETTER })
    }
    expect(links).toBeLessThanOrEqual(3)
  })
})

describe('somebody at an open session', () => {
  it('needs the phone for a new password too', async () => {
    expect((await house.anna.put('/auth/password', { current: GOOD, next: BETTER })).body).toEqual({ code: 'phone-code-wrong' })
    expect((await browser(world).login(GOOD)).status).toBe(204)
    expect((await house.anna.put('/auth/password', { current: GOOD, next: BETTER, code: house.nextCode() })).status).toBe(204)
  })

  it('leaves traces when guessing the password, and is out after five', async () => {
    for (let i = 0; i < 5; i++) expect((await house.anna.post('/auth/second-step/start', { password: `wrong ${i}`, code: '1' })).body).toEqual({ code: 'password-wrong' })
    expect((await kinds()).filter((k) => k === 'wrong-password')).toHaveLength(5)
    expect((await house.anna.get('/auth/me')).status).toBe(401)
    expect(await kinds()).toContain('session-ended')
  })

  it('is out after five wrong passwords however slowly, and the owner hears of it once', async () => {
    const phone = browser(world)
    await phone.login(GOOD)
    await phone.post('/auth/code', { code: house.nextCode() })
    const guess = async (who: typeof phone) => {
      // As if a quarter of an hour had passed since the last one.
      await world.prisma.loginTries.deleteMany()
      return (await who.post('/auth/second-step/start', { password: 'wrong', code: '1' })).status
    }
    for (let i = 0; i < 5; i++) expect(await guess(phone)).toBe(400)
    expect((await phone.get('/auth/me')).status).toBe(401)
    await until(() => server.mailbox.mails.some((m) => /wrong password/.test(m.text)))
    // One mistake somewhere else does not end that login too.
    expect(await guess(house.anna)).toBe(400)
    expect((await house.anna.get('/auth/me')).status).toBe(200)
  })

  it('cannot go back into the setup to invite without the password', async () => {
    await house.anna.put('/setup/step', { step: null })
    await house.anna.put('/setup/step', { step: 'accounts' })
    // Going through it again is a button under Household, and must work.
    expect((await house.anna.get('/auth/me')).body.setup).toBe('accounts')
    expect((await house.anna.post('/setup/invite')).body).toEqual({ code: 'proof-needed' })
  })

  it('cannot push the important out of "Login and security" with ever new browsers', async () => {
    const thief = async (agent: string) => { const b = browser(world, { agent }); for (const [k, v] of house.anna.jar) b.jar.set(k, v); await b.get('/auth/me') }
    for (const app of ['Edg', 'Opera', 'SamsungBrowser', 'Firefox', 'Chrome', 'Safari']) for (const system of ['iPhone', 'iPad', 'Android', 'Windows', 'Macintosh', 'CrOS']) await thief(`${app}/1 (${system})`)
    expect((await kinds()).filter((k) => k === 'session-moved').length).toBeLessThanOrEqual(5)
    expect((await house.anna.get('/auth/safety')).body.events.map((e: { kind: string }) => e.kind)).toContain('second-step-on')
  })
})

describe('a stranger', () => {
  it('cannot push the important out of "Login and security" with links', async () => {
    const { id } = await annaRow()
    await world.prisma.loginEvent.createMany({ data: Array.from({ length: 60 }, (_, i) => ({ userId: id, kind: 'reset-asked', device: 'x', address: 'y', at: new Date(Date.now() + i) })) })
    expect((await house.anna.get('/auth/safety')).body.events.map((e: { kind: string }) => e.kind)).toContain('second-step-on')
  })

  it('does not keep a known browser out by keeping the server busy, and costs it no tries', async () => {
    const flood = Array.from({ length: 28 }, (_, i) => browser(world, { address: '198.51.100.66' }).login('wrong', `nobody${i}@example.com`))
    await new Promise((r) => setTimeout(r, 60))
    const statuses = []
    for (let i = 0; i < 6; i++) statuses.push((await house.anna.login(GOOD)).status)
    await Promise.all(flood)
    expect(statuses).toEqual(Array(6).fill(204))
  })

  it('leaves the same line in the log of the server for a person and for nobody', async () => {
    const lines: string[] = []
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((line: string) => void lines.push(line))
    await browser(world, { address: '198.51.100.7' }).login('wrong')
    await browser(world, { address: '198.51.100.8' }).login('wrong', 'nobody@example.com')
    await until(() => lines.length >= 2)
    expect(lines.sort()).toEqual(['wrong-password from 198.51.100.7', 'wrong-password from 198.51.100.8'])
  })
})

it('a stolen database holds no weak hash of a password that was hashed anew', async () => {
  await world.prisma.user.updateMany({ where: { name: 'Anna' }, data: { passwordHash: await hash(GOOD), passwordMark: null } })
  await browser(world).login(GOOD)
  const { passwordHash, passwordMark } = await annaRow()
  expect(passwordHash).toContain('m=65536')
  expect(passwordMark).toMatch(/^[0-9a-f]{64}$/)
  await expect(verify(passwordMark!, GOOD)).rejects.toThrow()
})

it('a new secret is finished only when every phone key is sealed with it', async () => {
  const { currentSecret, isSealedNow, seal } = await import('../src/auth/secrets.js')
  const sealed = seal('a key', 'x'), before = currentSecret()
  expect(isSealedNow(sealed, 'x')).toBe(true)
  process.env['SESSION_SECRET'] = 'another one, long enough for a server 123'
  process.env['SESSION_SECRET_PREVIOUS'] = before
  try { expect(isSealedNow(sealed, 'x')).toBe(false) } finally { process.env['SESSION_SECRET'] = before; delete process.env['SESSION_SECRET_PREVIOUS'] }
})
