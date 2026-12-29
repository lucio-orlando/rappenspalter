import { afterAll, afterEach, beforeAll, expect, it } from 'vitest'
import { annaMovesIn, startServer, until, withEnv } from './server.js'

let server: Awaited<ReturnType<typeof startServer>>
beforeAll(async () => { server = await startServer() })
afterAll(() => server.stop())
let restore = () => {}
afterEach(() => restore())

const testMail = async (email: string) => (await import('../src/mail/test-mail.js')).testMail(server.world.prisma, email)

it('a test mail arrives, also before anybody has moved in, and in the language of the person', async () => {
  server.mailbox.mails.length = 0
  expect(await testMail('Somebody@example.com')).toMatch(/somebody@example.com/)
  expect(server.mailbox.mails.map((m) => m.to)).toEqual(['somebody@example.com'])
  expect(server.mailbox.mails[0]!.text).toMatch(/mail from your Rappenspalter works/i)
  await annaMovesIn(server.world)
  await until(() => server.mailbox.mails.length > 1)
  await server.world.prisma.user.updateMany({ where: { email: 'anna@example.com' }, data: { language: 'de' } })
  server.mailbox.mails.length = 0
  await testMail('anna@example.com')
  expect(server.mailbox.mails[0]!.text).toMatch(/Mails von deinem Rappenspalter kommen an/)
})

it('says what is wrong, and never the password of the mail account', async () => {
  await expect(testMail('nonsense')).rejects.toThrow(/Which address/)
  restore = withEnv({ SMTP_URL: '' })
  await expect(testMail('anna@example.com')).rejects.toThrow(/SMTP_URL and MAIL_FROM/)
  process.env['SMTP_URL'] = 'smtp://anna:very-hidden@127.0.0.1:1'
  const error = await testMail('anna@example.com').then(() => null, (e: Error) => e)
  expect(error!.message).toMatch(/127\.0\.0\.1:1/)
  expect(error!.message).toMatch(/ECONNREFUSED|ESOCKET/)
  expect(error!.message).not.toContain('very-hidden')
})
