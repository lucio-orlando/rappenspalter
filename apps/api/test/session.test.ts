import { createRequire } from 'node:module'
import request from 'supertest'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, inject, it, vi } from 'vitest'
import { LoginRateLimit } from '../src/auth/rate-limit.js'
import { HEADER, startWorld, type World } from './world.js'

let world: World
beforeAll(async () => { world = await startWorld() })
afterAll(() => world.stop())
beforeEach(() => (world.app.get(LoginRateLimit) as any).failures.clear())
afterEach(() => void vi.useRealTimers())

const later = (minutes: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 })
const cookieOf = (response: { headers: Record<string, any> }) => response.headers['set-cookie'][0].split(';')[0] as string
const login = (password = 'rappenspalter', stay = false) => request(world.server).post('/api/auth/login').set(HEADER).send({ email: 'lea@example.com', password, stay })
const get = (cookie: string, path = '/auth/me') => request(world.server).get(`/api${path}`).set('Cookie', cookie)
const send = (cookie: string, method: 'post' | 'put', path: string, body: object = {}) => request(world.server)[method](`/api${path}`).set(HEADER).set('Cookie', cookie).send(body)

describe('a login', () => {
  it('ends by itself when nobody does anything, however often the page asks for data', async () => {
    const response = await login()
    const cookie = cookieOf(response)
    // Gone when the browser closes, too.
    expect(response.headers['set-cookie']![0]).not.toMatch(/Max-Age|Expires/)
    expect((await get(cookie)).body.idleMinutes).toBe(15)
    later(14)
    const quiet = await get(cookie)
    expect([quiet.status, quiet.headers['set-cookie']]).toEqual([200, undefined])
    later(4)
    expect((await get(cookie)).status).toBe(401)
  })

  it('goes on while somebody is there', async () => {
    let cookie = cookieOf(await login())
    for (let i = 0; i < 4; i++) {
      later(14)
      const renewed = await send(cookie, 'post', '/auth/active')
      expect(renewed.status).toBe(204)
      cookie = cookieOf(renewed)
    }
    expect((await get(cookie)).status).toBe(200)
    later(20)
    expect((await send(cookie, 'post', '/auth/active')).status).toBe(401)
  })

  it('stays for 14 days for those who ask for it, and is never made longer', async () => {
    const response = await login('rappenspalter', true)
    expect(response.headers['set-cookie']![0]).toMatch(/Max-Age=1209600/)
    const cookie = cookieOf(response)
    expect((await get(cookie)).body.idleMinutes).toBeNull()
    expect((await send(cookie, 'post', '/auth/active')).headers['set-cookie']).toBeUndefined()
    later(13 * 24 * 60)
    expect((await get(cookie)).status).toBe(200)
    later(2 * 24 * 60)
    expect((await get(cookie)).status).toBe(401)
  })

  it('can be left on this browser alone', async () => {
    const [here, elsewhere] = [cookieOf(await login()), cookieOf(await login())]
    const left = await send(here, 'post', '/auth/leave')
    expect(left.status).toBe(204)
    expect(left.headers['set-cookie']![0]).toMatch(/^rappen_session=;/)
    expect((await get(elsewhere)).status).toBe(200)
  })
})

describe('a new password', () => {
  const change = (cookie: string, current: string, next: string) => send(cookie, 'put', '/auth/password', { current, next })

  it('needs the old one, ends every other session, and keeps this one', async () => {
    const [here, elsewhere] = [cookieOf(await login()), cookieOf(await login('rappenspalter', true))]
    expect((await change(here, 'wrong', 'a new long password')).body).toEqual({ code: 'password-wrong' })
    expect((await change(here, 'rappenspalter', 'short')).status).toBe(400)
    expect((await get(elsewhere)).status).toBe(200)
    const changed = await change(here, 'rappenspalter', 'a new long password')
    expect(changed.status).toBe(204)
    expect((await get(cookieOf(changed))).body).toMatchObject({ name: 'Lea', idleMinutes: 15 })
    expect([(await get(here)).status, (await get(elsewhere)).status]).toEqual([401, 401])
    expect((await login('rappenspalter')).status).toBe(401)
    expect((await login('a new long password')).status).toBe(204)
  })

  it('cannot be reached by guessing at an open screen', async () => {
    const cookie = cookieOf(await login('a new long password'))
    const statuses = (await Promise.all(Array.from({ length: 8 }, () => change(cookie, 'guess', 'another long one')))).map((r) => r.status)
    expect(statuses.filter((s) => s === 429)).toHaveLength(3)
    // Somebody guessing here does not lock the login.
    expect((await login('a new long password')).status).toBe(204)
  })
})

it('answers only under the names of this computer, unless told otherwise', async () => {
  const ask = async (host: string) => (await request(world.server).get('/api/auth/session').set('Host', host)).status
  for (const host of ['localhost:4711', '127.0.0.1:4711', '[::1]:4711', 'LOCALHOST']) expect([host, await ask(host)]).toEqual([host, 200])
  for (const host of ['evil.example', 'localhost.evil.example', '192.168.1.5:4711', 'evil.example:4711']) expect([host, await ask(host)]).toEqual([host, 403])
  process.env['ALLOWED_HOSTS'] = 'money.example, other.example'
  try {
    expect([await ask('money.example'), await ask('evil.example')]).toEqual([200, 403])
  } finally {
    delete process.env['ALLOWED_HOSTS']
  }
})

it('keeps the database behind a password of its own', async () => {
  const url = new URL(inject('databaseUrl'))
  expect(url.password).toMatch(/^[0-9a-f]{48}$/)
  url.password = 'rappen'
  const { Client } = createRequire(import.meta.url)('pg')
  await expect(new Client({ connectionString: url.href }).connect()).rejects.toThrow(/password/)
})
