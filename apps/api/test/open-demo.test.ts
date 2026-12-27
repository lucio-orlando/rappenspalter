import request from 'supertest'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { HEADER, startWorld, type World } from './world.js'

const SITE = 'https://demo.example.ch'
const HOST = { Host: 'demo.example.ch' }
let world: World
beforeAll(async () => {
  Object.assign(process.env, { DEMO_URL: SITE, SESSION_SECRET: '9f3a61c07be2d84f5a1690ce37b82d4f' })
  world = await startWorld(false)
})
afterAll(async () => {
  await world.stop()
  delete process.env['DEMO_URL']
})

/** A browser that keeps its cookies. */
const browser = (address = '203.0.113.1') => {
  const jar = new Map<string, string>()
  const call = async (method: 'get' | 'post' | 'put', path: string, body?: object) => {
    const response = await request(world.server)[method](`/api${path}`).set({ ...HOST, ...HEADER, Origin: SITE, 'X-Forwarded-For': address, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') }).send(body)
    for (const cookie of (response.headers['set-cookie'] ?? []) as unknown as string[]) jar.set(...(cookie.split(';')[0]!.split(/=(.*)/s).slice(0, 2) as [string, string]))
    return response
  }
  return { jar, call, as: (name: string) => call('post', '/auth/demo', { email: `${name}@example.com` }) }
}

it('offers Lea and Marco although nobody lives here yet, and no setup', async () => {
  const { call } = browser()
  expect((await call('get', '/auth/options')).body).toMatchObject({ demo: [{ name: 'Lea' }, { name: 'Marco' }], fresh: false, openDemo: true, server: false })
  const anna = { name: 'Anna', email: 'anna@example.com', password: 'a long password', partnerName: 'Ben', setupCode: '' }
  expect((await call('post', '/setup', anna)).status).toBe(404)
})

it('gives every visitor a household of their own', async () => {
  const [one, two] = [browser('203.0.113.1'), browser('203.0.113.2')]
  const entered = await one.as('lea')
  expect(entered.status).toBe(204)
  for (const cookie of entered.headers['set-cookie'] as unknown as string[]) expect(cookie).toMatch(/^__Host-.*HttpOnly; Secure; SameSite=Strict/)
  expect((await two.as('lea')).status).toBe(204)
  expect(await world.prisma.household.count()).toBe(2)

  expect((await one.call('post', '/tags', { name: 'Only here' })).status).toBeLessThan(300)
  const names = async (b: typeof one) => JSON.stringify((await b.call('get', '/tags')).body)
  expect(await names(one)).toContain('Only here')
  expect(await names(two)).not.toContain('Only here')

  // Logging out ends nothing for somebody else.
  await one.call('post', '/auth/logout')
  expect((await one.call('get', '/auth/me')).status).toBe(401)
  expect((await two.call('get', '/auth/me')).body.name).toBe('Lea')

  // The same browser finds its household again, and can look at it as the other person.
  expect((await one.as('marco')).status).toBe(204)
  expect((await one.call('get', '/auth/me')).body.name).toBe('Marco')
  expect(await names(one)).toContain('Only here')
  expect(await world.prisma.household.count()).toBe(2)
})

it('refuses people who are not in the demo, other names and other pages', async () => {
  expect((await browser('203.0.113.3').as('somebody')).status).toBe(404)
  expect((await request(world.server).get('/api/auth/options').set({ Host: 'evil.example' })).status).toBe(403)
  expect((await request(world.server).post('/api/auth/demo').set({ ...HOST, ...HEADER, Origin: 'https://evil.example' }).send({ email: 'lea@example.com' })).status).toBe(400)
})

it('does not let one network fill the database', async () => {
  const states: number[] = []
  for (let i = 0; i < 6; i++) states.push((await browser('198.51.100.9').as('lea')).status)
  expect(states).toEqual([204, 204, 204, 204, 204, 429])
})

it('takes away what is older than a day, and never a household that is not from the demo', async () => {
  const { OpenDemo } = await import('../src/demo/open-demo.service.js')
  const yesterday = new Date(Date.now() - 25 * 3_600_000)
  const visitor = browser('203.0.113.4')
  await visitor.as('lea')
  const { id: real } = await world.prisma.household.create({ data: { name: 'Real', users: { create: { name: 'Real', email: 'real@example.ch' } } } })
  const { id: empty } = await world.prisma.household.create({ data: { name: 'Empty' } })
  await world.prisma.household.updateMany({ data: { createdAt: yesterday } })
  // Its time is over, also when nobody has cleaned up yet.
  await visitor.as('lea')
  await world.app.get(OpenDemo).cleanUp()
  const left = await world.prisma.household.findMany({ select: { id: true, name: true } })
  expect(left.map((h) => h.id)).toEqual(expect.arrayContaining([real, empty]))
  expect(left.filter((h) => h.name === 'Lea and Marco')).toHaveLength(1)
  expect((await visitor.call('get', '/auth/me')).status).toBe(200)
})
