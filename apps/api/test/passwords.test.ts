import { hash } from '@node-rs/argon2'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.length > 0); server.mailbox.mails.length = 0 })
const stored = async () => (await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })).passwordHash!
const STRONG = /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/
const UMLAUT = 'zwölf grüne Türme über Zürich 47'

describe('the same password from another keyboard', () => {
  it('fits, whichever way it sends an umlaut', async () => {
    expect((await house.anna.put('/auth/password', { current: GOOD, next: UMLAUT.normalize('NFD'), code: house.nextCode() })).status).toBe(204)
    for (const form of ['NFC', 'NFD', 'NFKC', 'NFKD']) expect([form, (await browser(world).login(UMLAUT.normalize(form))).status]).toEqual([form, 204])
  })

  it('also goes on working when it was stored as typed, and then in every form', async () => {
    await world.prisma.user.updateMany({ where: { name: 'Anna' }, data: { passwordHash: await hash(UMLAUT.normalize('NFD')) } })
    expect((await browser(world).login(UMLAUT.normalize('NFC'))).status).toBe(401)
    expect((await browser(world).login(UMLAUT.normalize('NFD'))).status).toBe(204)
    expect((await browser(world).login(UMLAUT.normalize('NFC'))).status).toBe(204)
  })
})

describe('a hash from before', () => {
  it('is made anew at the next login, and changes nothing else', async () => {
    const old = await hash(GOOD)
    await world.prisma.user.updateMany({ where: { name: 'Anna' }, data: { passwordHash: old, passwordMark: null } })
    // Her browser was marked by the version before, which put the hash itself under the seal. It stays known.
    const { knownAs } = await import('../src/auth/cookies.js')
    const { stamp } = await import('../src/auth/secrets.js')
    const { id } = await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
    const mark = `0123456789abcdef01~${stamp('device', `0123456789abcdef01:${id}:${old}`)}`
    house.anna.jar.set('__Host-rappen_device', mark)
    const before = (await house.anna.get('/auth/me')).status
    expect((await house.anna.login('wrong')).status).toBe(401)
    expect(await stored()).toBe(old)
    // Two at the same time, so that one of them finds a hash that has just changed.
    const answers = await Promise.all([house.anna.login(GOOD), browser(world).login(GOOD)])
    expect([before, ...answers.map((a) => a.status)]).toEqual([200, 204, 204])
    expect(await stored()).toMatch(STRONG)
    const anna = await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
    const now = () => `__Host-rappen_device=${house.anna.jar.get('__Host-rappen_device')}`
    expect(knownAs(now(), anna)).toBe('0123456789abcdef01')
    await house.anna.login(GOOD)
    expect((await house.anna.post('/auth/code', { code: house.nextCode() })).status).toBe(204)
    expect(server.mailbox.mails).toHaveLength(0)
    // A new password makes the marks worthless, as before.
    const last = now()
    expect((await house.anna.put('/auth/password', { current: GOOD, next: BETTER, code: house.nextCode() })).status).toBe(204)
    expect(knownAs(last, await world.prisma.user.findFirstOrThrow({ where: { name: 'Anna' } }))).toBeNull()
  })

  it('is as strong as wanted from the start for a new password', async () => {
    expect(await stored()).toMatch(STRONG)
  })
})

it('does not run more than three checks at once, and sends the rest away before the memory is full', async () => {
  const { hashPassword, isPassword } = await import('../src/auth/passwords.js')
  const good = await hashPassword(GOOD)
  const answers = await Promise.allSettled(Array.from({ length: 60 }, () => isPassword(good, GOOD, 'stranger')))
  const done = answers.filter((a) => a.status === 'fulfilled')
  expect(done.length).toBeGreaterThanOrEqual(13)
  expect(done.length).toBeLessThan(60)
  expect(done.every((a) => a.value !== false)).toBe(true)
  expect(answers.flatMap((a) => (a.status === 'rejected' ? [(a.reason as { code: string }).code] : [])).every((code) => code === 'too-many-attempts')).toBe(true)
  // And afterwards everything is as before.
  expect(await isPassword(good, 'wrong', 'known')).toBe(false)
}, 30_000)

it('takes as long for nobody, an old hash and a new one', async () => {
  const { hashPassword, isPassword } = await import('../src/auth/passwords.js')
  const [old, strong] = [await hash(GOOD), await hashPassword(GOOD)]
  const time = async (stored: string | null) => {
    const all: number[] = []
    for (let i = 0; i < 25; i++) { const from = performance.now(); await isPassword(stored, 'wrong', 'known'); all.push(performance.now() - from) }
    return all.sort((a, b) => a - b)[12]!
  }
  await time(null)
  const [nobody, before, now] = [await time(null), await time(old), await time(strong)]
  for (const other of [before, now]) expect(Math.abs(other - nobody) / nobody).toBeLessThan(0.25)
}, 60_000)
