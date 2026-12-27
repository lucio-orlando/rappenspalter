import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { annaMovesIn, BETTER, browser, startServer, until, withEnv } from './server.js'
import type { World } from './world.js'

// Backups happen in a container of their own. The app only reads when the last good one was, and says so when there is none.
let server: Awaited<ReturnType<typeof startServer>>, world: World
let house: Awaited<ReturnType<typeof annaMovesIn>>
beforeAll(async () => { server = await startServer(); world = server.world })
afterAll(() => server.stop())
beforeEach(async () => {
  server.mailbox.mails.length = 0
  house = await annaMovesIn(world)
  await until(() => server.mailbox.mails.some((m) => /second step/.test(m.text)))
  server.mailbox.mails.length = 0
})
afterEach(() => void vi.useRealTimers())

const HOUR = 3_600_000
const lastGood = (hoursAgo: number | null) => world.prisma.backupState.update({ where: { id: 1 }, data: { lastGood: hoursAgo === null ? null : new Date(Date.now() - hoursAgo * HOUR), since: new Date(Date.now() - 300 * HOUR), told: null } })
const check = async () => {
  const { BackupWatch } = await import('../src/common/backup-watch.js')
  await world.app.get(BackupWatch, { strict: false }).check()
  await new Promise((r) => setTimeout(r, 150))
}
const state = async () => (await house.anna.get('/auth/me')).body.backup

describe('the last good backup', () => {
  it('is told to both, with a warning after 26 hours', async () => {
    await lastGood(25)
    expect(await state()).toEqual({ at: expect.stringMatching(/^\d{4}-/), late: false })
    await lastGood(27)
    expect(await state()).toMatchObject({ late: true })
    const { code } = (await house.anna.post('/setup/invite')).body
    const ben = browser(world)
    await ben.post('/setup/join', { code, email: 'ben@example.com', password: BETTER })
    const { codeAt } = await import('../src/auth/totp.js')
    const { key } = (await ben.post('/auth/second-step/start')).body
    await ben.post('/auth/second-step/confirm', { code: codeAt(key, Date.now()) })
    expect((await ben.get('/auth/me')).body.backup).toMatchObject({ late: true })
  })

  it('may be missing for the first hours of a new server, and then not', async () => {
    await world.prisma.backupState.update({ where: { id: 1 }, data: { lastGood: null, since: new Date(Date.now() - HOUR) } })
    expect(await state()).toEqual({ at: null, late: false })
    await lastGood(null)
    expect(await state()).toEqual({ at: null, late: true })
  })

  it('that is too old sends one mail to each, and another only after a good one', async () => {
    await lastGood(27)
    await check()
    await check()
    expect(server.mailbox.mails.map((m) => m.to)).toEqual(['anna@example.com'])
    expect(server.mailbox.mails[0]!.text).toMatch(/backup/i)
    await world.prisma.backupState.update({ where: { id: 1 }, data: { lastGood: new Date() } })
    await check()
    expect(server.mailbox.mails).toHaveLength(1)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 27 * HOUR })
    await check()
    expect(server.mailbox.mails).toHaveLength(2)
  })

  it('is no topic on the own computer', async () => {
    const restore = withEnv({ PUBLIC_URL: '' })
    try {
      await lastGood(100)
      await check()
      expect(server.mailbox.mails).toHaveLength(0)
    } finally {
      restore()
    }
  })
})
