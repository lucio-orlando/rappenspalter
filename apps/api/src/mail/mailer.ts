import { Injectable, Logger } from '@nestjs/common'
import { isLanguage } from '@rappen/core'
import { createTransport } from 'nodemailer'
import { canMail, settings } from '../common/settings.js'
import { type MailKind, mails } from './texts.js'

const SECONDS = 15_000

/** Sends by the mail server in the settings. A mail that fails stops nothing. */
@Injectable()
export class Mailer {
  private readonly log = new Logger('Mail')

  /** Does not wait: the answer to a request must not tell whether a mail went out. */
  sendLater<K extends MailKind>(to: { email: string | null; language: string }, kind: K, ...details: Parameters<(typeof mails)['en'][K]>) {
    if (!to.email || !canMail()) return
    const write = mails[isLanguage(to.language) ? to.language : 'en'][kind] as (...details: unknown[]) => { subject: string; text: string }
    void this.send(to.email, write(...details)).catch((error: unknown) => {
      // Never the address or the text.
      const { name, code } = error as { name?: string; code?: string }
      this.log.error(`A mail was not sent: ${name ?? 'Unknown'} ${code ?? ''}`)
    })
  }

  /** Waits, and throws when it did not work. */
  async send(to: string, { subject, text }: { subject: string; text: string }) {
    const url = new URL(settings.smtp())
    const isHere = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    const transport = createTransport({
      host: url.hostname.replace(/^\[|\]$/g, ''),
      port: Number(url.port) || (url.protocol === 'smtps:' ? 465 : 587),
      secure: url.protocol === 'smtps:',
      // Never in the clear over the internet.
      requireTLS: !isHere,
      ...(url.username ? { auth: { user: decodeURIComponent(url.username), pass: decodeURIComponent(url.password) } } : {}),
      connectionTimeout: SECONDS, greetingTimeout: SECONDS, socketTimeout: SECONDS,
      disableFileAccess: true, disableUrlAccess: true,
    })
    await transport.sendMail({ from: settings.mailFrom(), to: { name: '', address: to }, subject: `Rappenspalter: ${subject}`, text: `${text}\n`, headers: { 'Auto-Submitted': 'auto-generated' } })
  }
}
