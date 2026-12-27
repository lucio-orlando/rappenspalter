import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { HEADER, startWorld, type World } from './world.js'

let world: World
beforeAll(async () => { world = await startWorld() })
afterAll(() => world.stop())

const login = (email: string, password: string) => request(world.server).post('/api/auth/login').set(HEADER).send({ email, password })

it('logs in with email and password and sets a strict cookie', async () => {
  const response = await login(' Lea@Example.com ', 'rappenspalter')
  expect(response.status).toBe(204)
  const cookie = response.headers['set-cookie']![0]!
  expect(cookie).toMatch(/HttpOnly/)
  expect(cookie).toMatch(/SameSite=Strict/)
  const me = await request(world.server).get('/api/auth/me').set('Cookie', cookie.split(';')[0]!)
  expect(me.body).toMatchObject({ name: 'Lea', partnerName: 'Marco', today: '2026-12-10', lastCompleteMonth: '2026-11' })
})

it('stores argon2 hashes', async () => {
  const user = await world.prisma.user.findFirstOrThrow()
  expect(user.passwordHash).toMatch(/^\$argon2id\$/)
})

it('answers the same for a wrong password and an unknown person', async () => {
  const wrong = await login('lea@example.com', 'nope'), unknown = await login('nobody@example.com', 'nope')
  expect([wrong.status, wrong.body]).toEqual([401, { code: 'login-failed' }])
  expect([unknown.status, unknown.body]).toEqual([wrong.status, wrong.body])
})

it('blocks after five failures, even with the right password', async () => {
  for (let i = 0; i < 5; i++) await login('marco@example.com', 'nope')
  expect((await login('marco@example.com', 'rappenspalter')).status).toBe(429)
})

it('refuses forged and outdated cookies', async () => {
  const cookie = (await login('lea@example.com', 'rappenspalter')).headers['set-cookie']![0]!.split(';')[0]!
  const me = (c: string) => request(world.server).get('/api/auth/me').set('Cookie', c)
  expect((await me(cookie.slice(0, -2) + 'xx')).status).toBe(401)
  expect((await me('rappen_session=abc')).status).toBe(401)
  await request(world.server).post('/api/auth/logout').set(HEADER).set('Cookie', cookie)
  expect((await me(cookie)).status).toBe(401)
})

it('needs the custom header for every change', async () => {
  expect((await request(world.server).post('/api/auth/demo').send({ email: 'lea@example.com' })).status).toBe(400)
})

it('has a demo login in demo mode only', async () => {
  process.env['DEMO_MODE'] = 'false'
  try {
    expect((await request(world.server).post('/api/auth/demo').set(HEADER).send({ email: 'lea@example.com' })).status).toBe(404)
    expect((await request(world.server).get('/api/auth/options')).body).toEqual({ demo: [], fresh: false, invited: false, server: false, mail: false, passwordMinimum: 10, openDemo: false })
  } finally {
    process.env['DEMO_MODE'] = 'true'
  }
})

it('answers nobody who is signed out, on every route but those of the login page and the health check', async () => {
  const open = ['get /auth/options', 'get /auth/session', 'post /auth/login', 'post /auth/demo', 'post /auth/forgot', 'post /auth/reset', 'post /auth/leave', 'post /setup', 'post /setup/join', 'get /health']
  const routes = world.routes().filter(({ method, path }) => !open.includes(`${method} ${path}`))
  expect(routes.length).toBeGreaterThan(40)
  for (const { method, path } of routes) {
    const url = `/api${path.replace(':month', '2026-11').replace(':id', '3b241101-e2bb-4255-8caf-4136c566a962')}`
    const response = await request(world.server)[method as 'get'](url).set(HEADER)
    expect([method, path, response.status, response.body]).toEqual([method, path, 401, { code: 'signed-out' }])
  }
})
