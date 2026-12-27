import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { browser, SERVER, startServer, withEnv } from './server.js'
import { HEADER, type World } from './world.js'

describe('a public server', () => {
  const problems = async (values: Record<string, string>) => {
    const restore = withEnv({ ...SERVER, SMTP_URL: '', ...values })
    try {
      return (await import('../src/common/settings.js')).problemsWithSettings()
    } finally {
      restore()
    }
  }
  it('does not start with anything unsafe, and says all of it at once', async () => {
    expect(await problems({})).toEqual([])
    for (const [name, value] of [
      ['PUBLIC_URL', 'http://money.example'], ['PUBLIC_URL', 'money.example'], ['PUBLIC_URL', 'https://money.example/app'],
      ['SESSION_SECRET', 'short'], ['SESSION_SECRET', 'a'.repeat(64)], ['SESSION_SECRET', 'change-me-change-me-change-me-change-me'],
      ['DEMO_MODE', 'true'], ['SETUP_CODE', ''], ['SETUP_CODE', 'short'],
      ['SMTP_URL', 'mail.example'], ['MAIL_FROM', 'nobody'],
    ] as const) {
      const found = await problems({ SMTP_URL: 'smtps://u:p@mail.example', [name]: value })
      expect([name, value, found.length, found[0]?.startsWith(name)]).toEqual([name, value, 1, true])
    }
    const all = await problems({ DEMO_MODE: 'true', SETUP_CODE: '', SESSION_SECRET: 'my-own-secret' })
    expect(all).toHaveLength(3)
    // What is wrong is named, never repeated.
    expect(all.join()).not.toContain('my-own-secret')
  })
  it('keeps a demo on the internet apart from every real household', async () => {
    const demo = { PUBLIC_URL: '', SETUP_CODE: '', DEMO_MODE: 'true', DEMO_URL: 'https://demo.example' }
    expect(await problems(demo)).toEqual([])
    for (const [name, value] of [['DEMO_URL', 'http://demo.example'], ['DEMO_URL', 'https://demo.example/app'], ['DEMO_MODE', 'false'], ['SESSION_SECRET', 'short']] as const) {
      const found = await problems({ ...demo, [name]: value })
      expect([name, value, found.length, found[0]?.startsWith(name)]).toEqual([name, value, 1, true])
    }
    expect((await problems({ DEMO_URL: 'https://demo.example', DEMO_MODE: 'true' })).join()).toMatch(/DEMO_URL must be empty.*DEMO_MODE must be off/)
  })
  it('refuses to start then', async () => {
    const restore = withEnv({ ...SERVER, DEMO_MODE: 'true' })
    try {
      const { createApp } = await import('../src/app.js')
      await expect(createApp()).rejects.toThrow('DEMO_MODE')
    } finally {
      restore()
    }
  })
  it('asks for nothing new on the own computer', async () => {
    expect((await import('../src/common/settings.js')).problemsWithSettings()).toEqual([])
  })
})

describe('on the internet', () => {
  let server: Awaited<ReturnType<typeof startServer>>, world: World
  beforeAll(async () => { server = await startServer(); world = server.world })
  afterAll(() => server.stop())

  it('answers under its own name only, but the health check also inside', async () => {
    const ask = async (Host: string, path = '/auth/session') => (await request(world.server).get(`/api${path}`).set('Host', Host)).status
    expect(await ask('money.example')).toBe(200)
    for (const host of ['localhost:4711', '127.0.0.1', 'rappenspalter.localhost', 'evil.example']) expect([host, await ask(host)]).toEqual([host, 403])
    expect(await ask('localhost:4711', '/health')).toBe(200)
  })

  it('takes changes only from its own pages', async () => {
    const anna = browser(world)
    const leave = (Origin: string) => anna.post('/auth/leave', {}, { Origin })
    expect((await leave('https://money.example')).status).toBe(204)
    for (const origin of ['https://evil.example', 'http://money.example', 'null', 'https://money.example.evil.example']) expect([origin, (await leave(origin)).status]).toEqual([origin, 400])
  })

  it('tells browsers to come back with https only', async () => {
    expect((await browser(world).get('/auth/session')).headers['strict-transport-security']).toMatch(/max-age=\d{8}/)
  })

  it('counts wrong logins by the address the proxy saw, not by one the visitor made up', async () => {
    await world.forgetTries()
    const tryFrom = (forwarded: string, i: number) => request(world.server).post('/api/auth/login')
      .set({ ...HEADER, Host: 'money.example', 'X-Forwarded-For': forwarded }).send({ email: `somebody${i}@example.com`, password: 'wrong' })
    for (let i = 0; i < 30; i++) expect((await tryFrom(`198.51.100.${i}, 203.0.113.50`, i)).status).toBe(401)
    expect((await tryFrom('198.51.100.99, 203.0.113.50', 99)).status).toBe(429)
    expect((await tryFrom('203.0.113.51', 99)).status).toBe(401)
  })

  it('takes a whole home network of the new internet as one visitor', async () => {
    const { networkOf } = await import('../src/auth/rate-limit.js')
    expect(networkOf('2001:db8:1:2:aaaa::1')).toBe(networkOf('2001:db8:1:2:bbbb:1:2:3'))
    expect(networkOf('2001:db8:1:2::1')).not.toBe(networkOf('2001:db8:1:3::1'))
    expect(networkOf('::ffff:203.0.113.7')).toBe(networkOf('203.0.113.7'))
    expect(networkOf('203.0.113.7')).not.toBe(networkOf('203.0.113.8'))
  })
})
