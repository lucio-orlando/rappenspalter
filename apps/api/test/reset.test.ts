import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until, withEnv } from './server.js'
import type { World } from './world.js'

let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text))); server.mailbox.mails.length = 0 })
afterEach(() => void vi.useRealTimers())

const later = (minutes: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 })
const ask = (email = 'anna@example.com') => browser(world).post('/auth/forgot', { email })
const tokens = () => server.mailbox.mails.flatMap((m) => /https:\/\/money\.example\/reset#([\w-]+)/.exec(m.text)?.[1] ?? [])
const askAndRead = async () => {
  const before = tokens().length
  expect((await ask()).status).toBe(204)
  await until(() => tokens().length > before)
  return tokens().at(-1)!
}
const reset = (token: string, password = BETTER) => browser(world).post('/auth/reset', { token, password })

describe('a forgotten password', () => {
  it('is replaced with a link from a mail, which ends every login', async () => {
    const token = await askAndRead()
    expect(token.length).toBeGreaterThanOrEqual(43)
    expect(JSON.stringify(await world.prisma.passwordReset.findMany())).not.toContain(token)
    expect((await house.anna.get('/auth/me')).status).toBe(200)
    const done = await reset(token)
    expect(done.status).toBe(204)
    // It is no login by itself.
    expect((done.headers['set-cookie'] as string[]).map((c) => c.split('=')[0])).toEqual(['__Host-rappen_device'])
    expect((await house.anna.get('/auth/me')).status).toBe(401)
    expect((await browser(world).login(GOOD)).status).toBe(401)
    const phone = browser(world)
    expect((await phone.login(BETTER)).status).toBe(204)
    // A mailbox alone opens nothing.
    expect((await phone.get('/auth/session')).body).toEqual({ signedIn: false, next: 'code' })
    await until(() => server.mailbox.mails.some((m) => /password was changed/i.test(m.text)))
  })

  it('answers the same whether somebody lives here or not, and writes to nobody else', async () => {
    const [known, unknown] = [await ask(), await ask('stranger@example.com')]
    expect([unknown.status, unknown.body, Object.keys(unknown.headers)]).toEqual([known.status, known.body, Object.keys(known.headers)])
    await until(() => server.mailbox.mails.length > 0)
    await new Promise((r) => setTimeout(r, 200))
    expect(server.mailbox.mails.map((m) => m.to)).toEqual(['anna@example.com'])
  })

  it('takes a link once, for 30 minutes, and only the newest', async () => {
    const [first, second] = [await askAndRead(), await askAndRead()]
    expect((await reset(first)).body).toEqual({ code: 'link-wrong' })
    expect((await reset(second)).status).toBe(204)
    expect((await reset(second)).body).toEqual({ code: 'link-wrong' })
    const third = await askAndRead()
    later(31)
    expect((await reset(third)).body).toEqual({ code: 'link-wrong' })
  })

  it('takes a link once, also from two at the same moment', async () => {
    const token = await askAndRead()
    expect((await Promise.all([reset(token), reset(token, 'eleven purple trams at midnight')])).map((r) => r.status).sort()).toEqual([204, 400])
  })

  it('keeps the link when the new password is refused', async () => {
    const token = await askAndRead()
    for (const weak of ['short', 'anna@example.com', 'passwort1234', 'aaaaaaaaaaaaaaaa']) expect([weak, (await reset(token, weak)).body.code]).toEqual([weak, weak === 'short' ? 'invalid' : 'password-weak'])
    expect((await reset(token)).status).toBe(204)
  })

  it('does not fill a mailbox', async () => {
    const answers = []
    for (let i = 0; i < 6; i++) answers.push((await ask()).status)
    expect(answers).toEqual([204, 204, 204, 429, 429, 429])
  })

  it('says so when the server cannot send mail', async () => {
    const restore = withEnv({ SMTP_URL: '' })
    try {
      expect((await browser(world).get('/auth/options')).body.mail).toBe(false)
      expect((await ask()).status).toBe(404)
    } finally {
      restore()
    }
    expect((await browser(world).get('/auth/options')).body.mail).toBe(true)
  })

  it('goes on when the mail server is down', async () => {
    const restore = withEnv({ SMTP_URL: 'smtp://127.0.0.1:1' })
    try {
      expect((await ask()).status).toBe(204)
    } finally {
      restore()
    }
  })
})

describe('the command on the server', () => {
  const command = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.resolve('dist/auth/cli.js'), ...args], { env: process.env, encoding: 'utf8' })
    return { status, out: stdout + stderr }
  }
  it('prints a link that works', async () => {
    const { status, out } = command('reset-link', 'Anna@example.com')
    expect(status).toBe(0)
    expect((await reset(/reset#([\w-]+)/.exec(out)![1]!)).status).toBe(204)
  })
  it('takes a lost second step away, so that the next login sets up a new one', async () => {
    expect(command('remove-second-step', 'anna@example.com').status).toBe(0)
    expect((await house.anna.get('/auth/me')).status).toBe(401)
    const phone = browser(world)
    await phone.login(GOOD)
    expect((await phone.get('/auth/session')).body).toEqual({ signedIn: false, next: 'second-step' })
  })
  it('says when it knows nobody', () => {
    expect(command('reset-link', 'nobody@example.com').status).toBe(1)
    expect(command('nonsense').status).toBe(1)
  })
})

describe('a password on a server', () => {
  it('has to be hard to guess, also a new one', async () => {
    const change = (next: string, code = '') => house.anna.put('/auth/password', { current: GOOD, next, code })
    for (const weak of ['Passwort123!', 'qwertzuiop12', 'annaannaanna', 'schweiz2026!', 'Sommer2026!!', 'Zuerich2026!']) expect([weak, (await change(weak)).body]).toEqual([weak, { code: 'password-weak' }])
    expect((await change(BETTER, house.nextCode())).status).toBe(204)
    expect((await house.anna.get('/auth/me')).status).toBe(200)
  })
  it('from before the move is not enough any more when it is weak', async () => {
    const { hash } = await import('@node-rs/argon2')
    await world.prisma.user.updateMany({ where: { name: 'Anna' }, data: { passwordHash: await hash('passwort12') } })
    expect((await browser(world).login('passwort12')).body).toEqual({ code: 'password-outdated' })
  })
})
