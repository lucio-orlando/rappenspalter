import { isLanguage } from '@rappen/core'
import type { PrismaService } from '../common/prisma.service.js'
import { canMail, settings } from '../common/settings.js'
import { Mailer } from './mailer.js'
import { mails } from './texts.js'

/** One mail to try the settings, for whoever runs the server. Says what went well, or throws with the reason. */
export async function testMail(prisma: PrismaService, address: string): Promise<string> {
  const email = address.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error('Which address should get it? For example: ./server/rappen test-mail anna@example.ch')
  if (!canMail()) throw new Error('There is no mail server yet. Fill in SMTP_URL and MAIL_FROM in server/.env.')
  // Before the first start there is no table to ask.
  const user = await prisma.user.findUnique({ where: { email }, select: { language: true } }).catch(() => null)
  try {
    await new Mailer().send(email, mails[user && isLanguage(user.language) ? user.language : 'en'].test())
  } catch (error) {
    const { code = '', response, message } = error as { code?: string; response?: string; message: string }
    const { host } = new URL(settings.smtp())
    throw new Error(`${host} did not take the mail: ${code} ${response ?? message}${HINTS[code] ? `\n${HINTS[code]}` : ''}`, { cause: error })
  }
  return `The mail server took it. Look into the mailbox of ${email}, also under spam.`
}

const HINTS: Record<string, string> = {
  EAUTH: 'Name or password in SMTP_URL are wrong. Special characters are written as %40 and so on.',
  EDNS: 'The name of the mail server in SMTP_URL is wrong.',
  ETIMEDOUT: 'No answer. Some hosting companies block mail until you ask them, and the port may be wrong: 465 with smtps://, 587 with smtp://.',
  ESOCKET: 'No connection. Is the port right? 465 with smtps://, 587 with smtp://.',
  ETLS: 'The mail server offers no encryption on this port. Without it the app sends nothing.',
  EENVELOPE: 'The mail server does not accept the sender or the receiver. MAIL_FROM usually has to be the address of the mail account.',
}
