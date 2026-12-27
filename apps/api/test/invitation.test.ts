import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, GOOD, startServer, until } from './server.js'
import type { World } from './world.js'

// The place of the partner: who may give it away, who hears about it, and how it becomes free again.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => { server.mailbox.mails.length = 0; house = await annaMovesIn(world); await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text))); server.mailbox.mails.length = 0 })
afterEach(() => void vi.useRealTimers())

const later = (minutes: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + minutes * 60_000 })
const eventsOf = async (name: string) => (await world.prisma.loginEvent.findMany({ where: { user: { name } }, orderBy: { at: 'desc' } })).map((e) => e.kind)
const join = (code: string, email = 'ben@example.com', address = '198.51.100.9') => browser(world, { address }).post('/setup/join', { code, email, password: BETTER })

describe('a code for the partner', () => {
  it('goes smoothly right after a complete login', async () => {
    expect((await house.anna.post('/setup/invite')).body).toMatchObject({ days: 7 })
    expect(await eventsOf('Anna')).toContain('invited')
  })

  it('needs password and phone at a screen that has been open for a while', async () => {
    later(6)
    const { anna } = house
    expect((await anna.post('/setup/invite')).body).toEqual({ code: 'proof-needed' })
    // Asking for the setup again does not bring the easy way back.
    await anna.put('/setup/step', { step: 'accounts' })
    expect((await anna.post('/setup/invite')).body).toEqual({ code: 'proof-needed' })
    expect((await anna.post('/setup/invite', { password: 'wrong', code: house.nextCode() })).body).toEqual({ code: 'password-wrong' })
    expect((await anna.post('/setup/invite', { password: GOOD, code: '000000' })).body).toEqual({ code: 'phone-code-wrong' })
    expect(await world.prisma.user.count({ where: { inviteHash: { not: null } } })).toBe(0)
    expect((await anna.post('/setup/invite', { password: GOOD, code: house.nextCode() })).body.code).toMatch(/^[A-Z2-9]{5}-/)
  })

  it('does not count the question for a proof as a wrong password', async () => {
    later(6)
    for (let i = 0; i < 8; i++) expect((await house.anna.post('/setup/invite')).body).toEqual({ code: 'proof-needed' })
    expect((await house.anna.post('/setup/invite', { password: GOOD, code: house.nextCode() })).status).toBe(201)
  })

  it('can be withdrawn, and then opens nothing', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body
    expect((await house.anna.get('/auth/me')).body.inviteUntil).toMatch(/^\d{4}-/)
    expect((await house.anna.delete('/setup/invite')).status).toBe(204)
    expect((await house.anna.get('/auth/me')).body.inviteUntil).toBeNull()
    expect((await join(code)).body).toEqual({ code: 'code-wrong' })
    expect(await eventsOf('Anna')).toContain('invite-withdrawn')
    expect((await house.anna.delete('/setup/invite')).status).toBe(404)
  })

  it('tells who invited when somebody has joined, with the address, in the log and by mail', async () => {
    const { code } = (await house.anna.post('/setup/invite')).body
    expect((await join(code)).status).toBe(204)
    const [event] = await world.prisma.loginEvent.findMany({ where: { user: { name: 'Anna' }, kind: 'partner-joined' } })
    expect(event).toMatchObject({ address: '198.51.100.9', device: 'Firefox, Linux' })
    await until(() => server.mailbox.mails.length > 0)
    expect(server.mailbox.mails.map((m) => m.to)).toEqual(['anna@example.com'])
    expect(server.mailbox.mails[0]!.text).toMatch(/joined.*198\.51\.100\.9/s)
    // Mail travels through many hands.
    expect(server.mailbox.mails[0]!.text).not.toMatch(/Ben|ben@/)
  })
})

describe('a place that a stranger has taken', () => {
  const command = (...args: string[]) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [path.resolve('dist/auth/cli.js'), ...args], { env: process.env, encoding: 'utf8' })
    return { status, out: stdout + stderr }
  }
  const strangerJoins = async () => {
    const eve = browser(world, { address: '198.51.100.9' })
    await eve.post('/setup/join', { code: (await house.anna.post('/setup/invite')).body.code, email: 'eve@example.com', password: BETTER })
    const { codeAt } = await import('../src/auth/totp.js')
    const { key } = (await eve.post('/auth/second-step/start')).body
    await eve.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })
    return eve
  }

  it('first says what would go, and changes nothing without a clear yes', async () => {
    const eve = await strangerJoins()
    await eve.post('/accounts', { name: 'Hers', kind: 'BANK', owner: 'me', iban: null })
    const { status, out } = command('empty-place', 'eve@example.com')
    expect(status).toBe(0)
    expect(out).toMatch(/1 account/)
    expect((await eve.get('/auth/me')).status).toBe(200)
  })

  it('becomes free: logins, phone and own things of the stranger are gone, the rest stays', async () => {
    const eve = await strangerJoins()
    await eve.post('/accounts', { name: 'Hers', kind: 'BANK', owner: 'me', iban: null })
    await house.anna.post('/accounts', { name: 'Annas', kind: 'BANK', owner: 'me', iban: null })
    await house.anna.post('/accounts', { name: 'Ours', kind: 'BANK', owner: 'both', iban: null })
    expect(command('empty-place', 'eve@example.com', '--yes').status).toBe(0)
    expect((await eve.get('/auth/me')).status).toBe(401)
    expect((await browser(world).login(BETTER, 'eve@example.com')).status).toBe(401)
    expect((await house.anna.get('/accounts')).body.map((a: any) => a.name).sort()).toEqual(['Annas', 'Ours'])
    expect(await world.prisma.account.count()).toBe(2)
    expect((await house.anna.get('/auth/me')).body).toMatchObject({ partnerName: 'Ben', partnerJoined: false })
    // The right one can come now, and finds nothing of the stranger.
    const { code } = (await house.anna.post('/setup/invite')).body
    expect((await join(code)).status).toBe(204)
  })

  it('takes rows, files and rules of the stranger along, also those in the shared account', async () => {
    const eve = await strangerJoins()
    const { prisma } = world
    const { id: userId, householdId } = await prisma.user.findFirstOrThrow({ where: { name: 'Ben' } })
    const anna = await prisma.user.findFirstOrThrow({ where: { name: 'Anna' } })
    await eve.post('/accounts', { name: 'Hers', kind: 'BANK', owner: 'me', iban: null })
    await house.anna.post('/accounts', { name: 'Ours', kind: 'BANK', owner: 'both', iban: null })
    const [hers, ours] = await Promise.all(['Hers', 'Ours'].map((name) => prisma.account.findFirstOrThrow({ where: { name } })))
    const merchant = await prisma.merchant.create({ data: { householdId, key: 'x', name: 'X' } })
    const category = await prisma.category.findFirstOrThrow({ where: { householdId } })
    const month = await prisma.checkIn.create({ data: { householdId, userId, month: '2026-11', seed: 1 } })
    await prisma.rule.create({ data: { householdId, userId, merchantId: merchant.id, categoryId: category.id } })
    const file = async (account: string, user: string) => {
      const batch = await prisma.importBatch.create({ data: { householdId, accountId: account, userId: user, fileName: 'a', fileHash: 'a', format: 'csv', rowCount: 1, newCount: 1, knownCount: 0, transferCount: 0, sortedCount: 0, reviewCount: 1 } })
      return prisma.transaction.create({ data: { householdId, accountId: account, importBatchId: batch.id, date: '2026-11-02', amount: -100, currency: 'CHF', rawText: 'a', dedupeKey: 'a', splits: { create: { amount: -100 } } } })
    }
    await file(hers!.id, userId)
    const joint = await file(ours!.id, userId), annas = await file(ours!.id, anna.id)
    await prisma.rating.create({ data: { userId, transactionId: annas.id, score: 1, checkInId: month.id } })
    expect(command('empty-place', 'eve@example.com', '--yes').status).toBe(0)
    expect((await prisma.transaction.findMany()).map((t) => t.id)).toEqual([annas.id])
    expect(joint.id).not.toBe(annas.id)
    expect([await prisma.rule.count(), await prisma.rating.count(), await prisma.checkIn.count(), await prisma.importBatch.count()]).toEqual([0, 0, 0, 1])
  })

  it('refuses for the only one who lives here, and for nobody', () => {
    expect(command('empty-place', 'anna@example.com', '--yes')).toMatchObject({ status: 1 })
    expect(command('empty-place', 'nobody@example.com', '--yes')).toMatchObject({ status: 1 })
  })
})
