import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { standardCategories } from '@rappen/core'
import { HEADER, IBAN, row, startWorld, type World } from './world.js'

let world: World
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => {
  const { clearAll } = await import('../src/demo/seed.js')
  await clearAll(world.prisma)
  await world.forgetTries()
})

const ANNA = { name: 'Anna', email: 'Anna@Example.com ', password: 'a long password', partnerName: 'Ben' }
const post = (path: string, body: object = {}) => request(world.server).post(`/api${path}`).set(HEADER).send(body)
const cookieOf = (response: { headers: Record<string, any> }) => response.headers['set-cookie'][0].split(';')[0] as string
const as = (cookie: string) => ({
  get: (path: string) => request(world.server).get(`/api${path}`).set('Cookie', cookie),
  send: (method: 'post' | 'put' | 'delete', path: string, body: object = {}) => request(world.server)[method](`/api${path}`).set(HEADER).set('Cookie', cookie).send(body),
})
const options = async () => (await request(world.server).get('/api/auth/options')).body
const settle = async () => as(cookieOf(await post('/setup', ANNA)))
const join = async (code: string, email = 'ben@example.com') => post('/setup/join', { code, email, password: 'another password' })

describe('a new installation', () => {
  it('says that nobody lives here yet, and takes the first household', async () => {
    expect(await options()).toEqual({ demo: [], fresh: true, invited: false, server: false, mail: false, passwordMinimum: 10, openDemo: false })
    const created = await post('/setup', ANNA)
    expect(created.status).toBe(204)
    expect(created.headers['set-cookie']![0]).toMatch(/HttpOnly.*SameSite=Strict/)
    const anna = as(cookieOf(created))
    expect((await anna.get('/auth/me')).body).toMatchObject({ name: 'Anna', partnerName: 'Ben', partnerJoined: false, setup: 'accounts' })
    expect((await anna.get('/categories')).body).toHaveLength(standardCategories.length)
    expect(await options()).toEqual({ demo: [], fresh: false, invited: true, server: false, mail: false, passwordMinimum: 10, openDemo: false })
    expect((await post('/auth/login', { email: 'anna@example.com', password: ANNA.password })).status).toBe(204)
  })

  it('is taken once, also when two people press the button together', async () => {
    const answers = await Promise.all([post('/setup', ANNA), post('/setup', { ...ANNA, email: 'eve@example.com' })])
    expect(answers.map((a) => a.status).sort()).toEqual([204, 404])
    expect(await world.prisma.household.count()).toBe(1)
    expect((await post('/setup', { ...ANNA, email: 'eve@example.com' })).body).toEqual({ code: 'not-found' })
  })

  it('refuses a short password, a wrong email, and missing names', async () => {
    for (const wrong of [{ password: 'short' }, { email: 'anna' }, { name: '  ' }, { partnerName: '' }]) {
      expect((await post('/setup', { ...ANNA, ...wrong })).status, JSON.stringify(wrong)).toBe(400)
    }
    expect(await world.prisma.user.count()).toBe(0)
  })
})

describe('the partner', () => {
  it('joins with a code, chooses a password alone, and then sees no private account', async () => {
    const anna = await settle()
    await anna.send('post', '/accounts', { name: 'Annas secret', kind: 'BANK', owner: 'me', iban: null })
    await anna.send('post', '/accounts', { name: 'Ours', kind: 'BANK', owner: 'both', iban: null })
    const { body } = await anna.send('post', '/setup/invite')
    expect(body.code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
    expect(JSON.stringify(await world.prisma.user.findMany())).not.toContain(body.code.replace('-', ''))
    const joined = await join(` ${body.code.toLowerCase().replace('-', ' ')} `)
    expect(joined.status).toBe(204)
    const ben = as(cookieOf(joined))
    expect((await ben.get('/auth/me')).body).toMatchObject({ name: 'Ben', partnerName: 'Anna', partnerJoined: true, setup: 'accounts' })
    expect((await ben.get('/accounts')).body.map((a: any) => a.name)).toEqual(['Ours'])
    expect((await anna.get('/auth/me')).body.partnerJoined).toBe(true)
    expect((await options()).invited).toBe(false)
  })

  it('cannot be invited again after joining, so nobody can take the place over', async () => {
    const anna = await settle()
    const { code } = (await anna.send('post', '/setup/invite')).body
    await join(code)
    expect((await anna.send('post', '/setup/invite')).status).toBe(404)
    expect((await join(code, 'eve@example.com')).body).toEqual({ code: 'code-wrong' })
  })

  it('gets in with the newest code only, and not after a week', async () => {
    const anna = await settle()
    const old = (await anna.send('post', '/setup/invite')).body.code
    const { code } = (await anna.send('post', '/setup/invite')).body
    expect((await join(old)).body).toEqual({ code: 'code-wrong' })
    await world.prisma.user.updateMany({ where: { name: 'Ben' }, data: { inviteExpires: new Date(Date.now() - 1000) } })
    expect((await join(code)).body).toEqual({ code: 'code-wrong' })
  })

  it('is told when the email is already used, and can try another one', async () => {
    const anna = await settle()
    const { code } = (await anna.send('post', '/setup/invite')).body
    expect((await join(code, 'anna@example.com')).body).toEqual({ code: 'email-taken' })
    expect((await join(code)).status).toBe(204)
  })

  it('cannot be guessed: five wrong codes, then a pause', async () => {
    await settle()
    const answers = await Promise.all(Array.from({ length: 9 }, () => join('AAAAA-AAAAA')))
    expect(answers.filter((a) => a.status === 429)).toHaveLength(4)
  })

  it('cannot log in before joining', async () => {
    await settle()
    for (const email of ['', 'null', 'ben@example.com']) expect((await post('/auth/login', { email: email || ' ', password: 'x' })).status).toBe(401)
  })
})

describe('the steps', () => {
  it('are remembered for each person', async () => {
    const anna = await settle()
    const ben = as(cookieOf(await join((await anna.send('post', '/setup/invite')).body.code)))
    expect((await anna.send('put', '/setup/step', { step: 'import' })).status).toBe(204)
    expect((await anna.get('/auth/me')).body.setup).toBe('import')
    expect((await ben.get('/auth/me')).body.setup).toBe('accounts')
    await anna.send('put', '/setup/step', { step: null })
    expect((await anna.get('/auth/me')).body.setup).toBeNull()
    expect((await anna.send('put', '/setup/step', { step: 'nonsense' })).status).toBe(400)
  })
})

describe('an account added by mistake', () => {
  it('can be removed while it is empty, by those who can see it', async () => {
    const anna = await settle()
    const ben = as(cookieOf(await join((await anna.send('post', '/setup/invite')).body.code)))
    const add = async (owner: 'me' | 'both', iban: string | null = null) => (await anna.send('post', '/accounts', { name: owner, kind: 'BANK', owner, iban })).body.id
    const [mine, ours] = [await add('me'), await add('both', IBAN)]
    expect((await ben.send('delete', `/accounts/${mine}`)).status).toBe(404)
    const files = await import('../src/demo/files.js')
    const upload = await request(world.server).post('/api/imports').set(HEADER).set('Cookie', cookieOf(await post('/auth/login', { email: 'anna@example.com', password: ANNA.password })))
      .field('plan', '[]').attach('files', Buffer.from(files.toCamt053(IBAN, [row('2026-11-01', -1000, 'COOP')])), 'a.xml')
    expect(upload.status).toBe(201)
    expect((await anna.send('delete', `/accounts/${ours}`)).status).toBe(400)
    expect((await anna.send('delete', `/accounts/${mine}`)).status).toBe(204)
    expect((await anna.get('/accounts')).body.map((a: any) => a.id)).toEqual([ours])
  })
})
