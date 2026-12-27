import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, SERVER, startServer, until } from './server.js'
import type { World } from './world.js'

let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text))); server.mailbox.mails.length = 0 })
afterEach(() => void vi.useRealTimers())

const later = (minutes: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 })
const stateOf = async (b: ReturnType<typeof browser>) => (await b.get('/auth/session')).body

it('counts like every authenticator app', async () => {
  const { codeAt } = await import('../src/auth/totp.js')
  // The examples of RFC 6238.
  const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
  for (const [seconds, code] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'], [20000000000, '353130']] as const) expect(codeAt(key, seconds * 1000)).toBe(code)
})

describe('setting up a server', () => {
  it('needs the code from its settings', async () => {
    const { clearAll } = await import('../src/demo/seed.js')
    await clearAll(world.prisma)
    const eve = browser(world, { address: '203.0.113.66' })
    const settle = (setupCode?: string) => eve.post('/setup', { name: 'Eve', email: 'eve@example.com', password: GOOD, partnerName: 'Bob', setupCode })
    expect((await eve.get('/auth/options')).body).toMatchObject({ fresh: true, server: true, passwordMinimum: 12 })
    for (const wrong of [undefined, '', 'open-sesame', 'OPEN-SESAME-2026x']) expect((await settle(wrong)).body).toEqual({ code: 'setup-code-wrong' })
    expect(await world.prisma.user.count()).toBe(0)
    expect((await settle(` ${SERVER.SETUP_CODE} `)).status).toBe(204)
  })

  it('leads to the second step before anything else', async () => {
    const { clearAll } = await import('../src/demo/seed.js')
    await clearAll(world.prisma)
    const anna = browser(world)
    await anna.post('/setup', { name: 'Anna', email: 'anna@example.com', password: GOOD, partnerName: 'Ben', setupCode: SERVER.SETUP_CODE })
    expect(await stateOf(anna)).toEqual({ signedIn: false, next: 'second-step' })
    expect((await anna.get('/auth/me')).status).toBe(401)
    expect((await anna.post('/auth/second-step/confirm', { code: '000000' })).body).toEqual({ code: 'phone-code-wrong' })
    const { key, address } = (await anna.post('/auth/second-step/start')).body
    expect(address).toMatch(/^otpauth:\/\/totp\/Rappenspalter:anna%40example\.com\?secret=[A-Z2-7]{32}&issuer=Rappenspalter$/)
    const { codeAt } = await import('../src/auth/totp.js')
    const done = await anna.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })
    expect(done.status).toBe(200)
    expect(new Set(done.body.codes).size).toBe(10)
    expect(await stateOf(anna)).toEqual({ signedIn: true, next: null })
    expect((await anna.get('/auth/me')).body).toMatchObject({ name: 'Anna', secondStep: true, server: true })
  })

  it('lets the partner in the same way', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body
    const ben = browser(world, { address: '203.0.113.8' })
    expect((await ben.post('/setup/join', { code, email: 'ben@example.com', password: 'password1234' })).body).toEqual({ code: 'password-weak' })
    expect((await ben.post('/setup/join', { code, email: 'ben@example.com', password: BETTER })).status).toBe(204)
    expect(await stateOf(ben)).toEqual({ signedIn: false, next: 'second-step' })
  })
})

describe('a login on a server', () => {
  it('needs the password and then a code, and opens nothing in between', async () => {
    const phone = browser(world)
    expect((await phone.login(GOOD)).status).toBe(204)
    expect(await stateOf(phone)).toEqual({ signedIn: false, next: 'code' })
    const open = /^\/(auth\/(options|session|login|demo|leave|forgot|reset|code)|setup|setup\/join|health)$/
    for (const { method, path } of world.routes().filter((r) => !open.test(r.path))) {
      const url = path.replace(':month', '2026-11').replace(/:\w+/, '3b241101-e2bb-4255-8caf-4136c566a962')
      expect([method, path, (await phone[method as 'get'](url)).status]).toEqual([method, path, 401])
    }
    const before = [...phone.jar.values()]
    expect((await phone.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
    expect(await stateOf(phone)).toEqual({ signedIn: true, next: null })
    // The half login cannot be used to go on.
    expect([...phone.jar.values()]).not.toContain(before[0])
  })

  it('keeps its cookie for this name, for https, and away from scripts', async () => {
    const cookies = (await browser(world).login(GOOD)).headers['set-cookie'] as string[]
    for (const cookie of cookies) expect(cookie).toMatch(/^__Host-[^;]+; (Max-Age=\d+; )?Path=\/;.* HttpOnly; Secure; SameSite=Strict$/)
  })

  it('takes every code once, and none from before', async () => {
    const [a, b] = [browser(world), browser(world)]
    await a.login(GOOD); await b.login(GOOD)
    const older = house.nextCode(), newer = house.nextCode()
    expect((await a.post('/auth/code', { code: newer })).status).toBe(204)
    for (const code of [newer, older]) expect((await b.post('/auth/code', { code })).body).toEqual({ code: 'phone-code-wrong' })
  })

  it('lets one of two in who use the same code at the same moment', async () => {
    const both = [browser(world), browser(world)]
    for (const b of both) await b.login(GOOD)
    const code = house.nextCode()
    expect((await Promise.all(both.map((b) => b.post('/auth/code', { code })))).map((r) => r.status).sort()).toEqual([204, 400])
  })

  it('takes each recovery code once, however it is typed, and tells by mail', async () => {
    const [a, b] = [browser(world), browser(world)]
    await a.login(GOOD); await b.login(GOOD)
    const [code] = house.codes as [string]
    expect((await a.post('/auth/code', { code: ` ${code.toLowerCase().replace('-', ' ')} ` })).status).toBe(204)
    expect((await b.post('/auth/code', { code })).body).toEqual({ code: 'phone-code-wrong' })
    expect((await a.get('/auth/safety')).body.codesLeft).toBe(9)
    await until(() => server.mailbox.mails.some((m) => /recovery code/i.test(m.text)))
  })

  it('makes guessing codes hopeless', async () => {
    const eve = browser(world)
    await eve.login(GOOD)
    const answers = []
    for (let i = 0; i < 8; i++) answers.push((await eve.post('/auth/code', { code: '123456' })).status)
    expect(answers).toEqual([400, 400, 400, 400, 400, 429, 429, 429])
    later(30)
    await eve.login(GOOD)
    expect((await eve.post('/auth/code', { code: '123456' })).status).toBe(400)
    later(1)
    expect((await eve.post('/auth/code', { code: '123456' })).status).toBe(429)
  })

  it('forgets a half login after ten minutes', async () => {
    const phone = browser(world)
    await phone.login(GOOD)
    later(11)
    expect(await stateOf(phone)).toEqual({ signedIn: false, next: null })
    expect((await phone.post('/auth/code', { code: house.nextCode() })).status).toBe(401)
  })

  it('is not kept out by a stranger who keeps guessing', async () => {
    const eve = browser(world, { address: '198.51.100.9' })
    for (let i = 0; i < 6; i++) await eve.login('wrong')
    expect((await eve.login(GOOD)).status).toBe(429)
    // Only the stranger waits: Anna gets in elsewhere, also with a browser that is new.
    expect((await browser(world).login(GOOD)).status).toBe(204)
    // Anna has been here with this browser before.
    expect((await house.anna.login(GOOD)).status).toBe(204)
    for (let i = 0; i < 5; i++) await house.anna.login('wrong')
    expect((await house.anna.login(GOOD)).status).toBe(429)
  })
})

describe('the devices', () => {
  const enter = async (b: ReturnType<typeof browser>, stay = false) => {
    await b.login(GOOD, 'anna@example.com', stay)
    expect((await b.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
    return b
  }
  it('are listed, and each can be logged out alone', async () => {
    const phone = await enter(browser(world, { address: '198.51.100.20', agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 20_0 like Mac OS X) AppleWebKit/605.1.15 Version/20.0 Mobile/15E148 Safari/604.1' }), true)
    const { sessions } = (await house.anna.get('/auth/safety')).body
    expect(sessions).toHaveLength(2)
    expect(sessions.map((s: any) => [s.here, s.device, s.stay])).toEqual([[true, 'Firefox, Linux', false], [false, 'Safari, iPhone', true]])
    expect(JSON.stringify(sessions)).not.toMatch(/hash|token/i)
    const { id } = sessions[1]
    expect((await house.anna.delete(`/auth/sessions/${id}`)).status).toBe(204)
    expect((await phone.get('/auth/me')).status).toBe(401)
    expect((await house.anna.get('/auth/me')).status).toBe(200)
    expect((await house.anna.delete(`/auth/sessions/${id}`)).status).toBe(404)
  })

  it('of the partner stay unknown', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body
    const ben = browser(world)
    await ben.post('/setup/join', { code, email: 'ben@example.com', password: BETTER })
    const [row] = await world.prisma.session.findMany({ where: { user: { name: 'Ben' } } })
    expect((await house.anna.delete(`/auth/sessions/${row!.id}`)).status).toBe(404)
    expect((await house.anna.get('/auth/safety')).body.sessions).toHaveLength(1)
  })

  it('are announced by mail when they are new, without a word about money', async () => {
    const phone = await enter(browser(world))
    await until(() => server.mailbox.mails.length > 0)
    const [mail] = server.mailbox.mails
    expect(mail!.to).toBe('anna@example.com')
    expect(mail!.text).toMatch(/Firefox, Linux/)
    expect(mail!.text).not.toMatch(/Ben|CHF/)
    server.mailbox.mails.length = 0
    await phone.post('/auth/leave')
    await enter(phone)
    await new Promise((r) => setTimeout(r, 300))
    expect(server.mailbox.mails).toEqual([])
  })

  it('end after twelve hours, also when somebody is always there', async () => {
    for (let i = 0; i < 12 * 5; i++) { later(12); if ((await house.anna.post('/auth/active')).status !== 204) break }
    later(5)
    expect((await house.anna.get('/auth/me')).status).toBe(401)
  })
})

it('keeps nothing in the database that opens a door', async () => {
  const everything = JSON.stringify([await world.prisma.session.findMany(), await world.prisma.user.findMany(), await world.prisma.recoveryCode.findMany()])
  for (const secret of [house.key, ...house.codes, ...house.codes.map((c) => c.replace('-', '')), ...house.anna.jar.values()]) expect(everything).not.toContain(secret)
})

describe('changing the second step', () => {
  it('needs the password and a code, and gives new recovery codes', async () => {
    expect((await house.anna.post('/auth/second-step/start')).body).toEqual({ code: 'password-wrong' })
    expect((await house.anna.post('/auth/second-step/start', { password: GOOD, code: '000000' })).body).toEqual({ code: 'phone-code-wrong' })
    const { key } = (await house.anna.post('/auth/second-step/start', { password: GOOD, code: house.nextCode() })).body
    const { codeAt } = await import('../src/auth/totp.js')
    // The old phone works until the new one has shown that it does.
    const other = browser(world)
    await other.login(GOOD)
    expect((await other.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
    const done = await house.anna.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })
    expect(done.body.codes).toHaveLength(10)
    expect((await other.get('/auth/me')).status).toBe(401)
    const phone = browser(world)
    await phone.login(GOOD)
    for (const old of [house.nextCode(), house.codes[0]!]) expect((await phone.post('/auth/code', { code: old })).body).toEqual({ code: 'phone-code-wrong' })
    expect((await phone.post('/auth/code', { code: done.body.codes[0] })).status).toBe(204)
  })

  it('cannot be turned off on a server', async () => {
    expect((await house.anna.post('/auth/second-step/off', { password: GOOD, code: house.nextCode() })).status).toBe(404)
  })

  it('hands out new recovery codes', async () => {
    const { codes } = (await house.anna.post('/auth/second-step/codes', { password: GOOD, code: house.nextCode() })).body
    expect(codes).toHaveLength(10)
    expect(codes).not.toContain(house.codes[0])
    const phone = browser(world)
    await phone.login(GOOD)
    expect((await phone.post('/auth/code', { code: house.codes[0] })).status).toBe(400)
  })
})

it('writes down what happened, for its owner only and for 90 days', async () => {
  await browser(world).login('wrong')
  const { events } = await vi.waitFor(async () => { const { body } = await house.anna.get('/auth/safety'); expect(body.events).toHaveLength(2); return body })
  expect(events.map((e: any) => e.kind)).toEqual(['wrong-password', 'second-step-on'])
  expect(events[0]).toMatchObject({ device: 'Firefox, Linux', address: '203.0.113.7' })
  later(91 * 24 * 60)
  const phone = browser(world)
  await phone.login(GOOD)
  expect((await phone.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
  expect(await world.prisma.loginEvent.count({ where: { kind: 'wrong-password' } })).toBe(0)
})
