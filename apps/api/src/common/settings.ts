import { PASSWORD_MINIMUM, PASSWORD_MINIMUM_SERVER } from '@rappen/core'

const read = (name: string) => process.env[name]?.trim() ?? ''

/** PUBLIC_URL turns the server mode on. Without it, the app is for this computer only. */
export const isServer = () => read('PUBLIC_URL') !== ''
export const isDemo = () => process.env['DEMO_MODE'] === 'true'
/** DEMO_URL opens the demo to the internet: invented people only, and a household of their own for every visitor. */
export const isOpenDemo = () => read('DEMO_URL') !== ''
/** Others can reach it, with https and one proxy in front. */
export const isOnline = () => isServer() || isOpenDemo()
export const canMail = () => read('SMTP_URL') !== '' && read('MAIL_FROM') !== ''
export const passwordMinimum = () => (isServer() ? PASSWORD_MINIMUM_SERVER : PASSWORD_MINIMUM)

const address = () => read('PUBLIC_URL') || read('DEMO_URL')

export const settings = {
  /** Where links in mails lead to, without a slash at the end. */
  origin: () => (isOnline() ? new URL(address()).origin : `http://rappenspalter.localhost:${process.env['RAPPEN_WEB_PORT'] ?? 4700}`),
  host: () => new URL(address()).hostname,
  setupCode: () => read('SETUP_CODE'),
  smtp: () => read('SMTP_URL'),
  mailFrom: () => read('MAIL_FROM'),
}

const parsed = (value: string) => (URL.canParse(value) ? new URL(value) : null)
const isWeakSecret = (value: string) => value.length < 32 || new Set(value).size < 10 || /change|example|secret/i.test(value)
const WEAK_SECRET = 'SESSION_SECRET must be random and have at least 32 characters, for example from: openssl rand -hex 32'
const isAddress = (value: string) => {
  const url = parsed(value)
  return url?.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash && !url.username
}

/** Everything that would make a public server unsafe. Names the settings, never their values. */
export function problemsWithSettings(): string[] {
  const problems: string[] = []
  const secret = process.env['SESSION_SECRET'] ?? ''
  if (isOpenDemo()) {
    if (isServer()) problems.push('DEMO_URL must be empty here: a demo and a real household never share an installation')
    if (!isAddress(read('DEMO_URL'))) problems.push('DEMO_URL must be an address like https://demo.example, with https and nothing behind the name')
    if (!isDemo()) problems.push('DEMO_MODE must be true together with DEMO_URL')
    if (!isServer() && isWeakSecret(secret)) problems.push(WEAK_SECRET)
    if (!isServer()) return problems
  }
  if (!isServer()) return secret.length < 32 ? ['SESSION_SECRET must have at least 32 characters'] : []
  if (!isAddress(read('PUBLIC_URL'))) problems.push('PUBLIC_URL must be an address like https://money.example, with https and nothing behind the name')
  if (isWeakSecret(secret)) problems.push(WEAK_SECRET)
  const previous = read('SESSION_SECRET_PREVIOUS')
  if (previous && (isWeakSecret(previous) || previous === secret)) problems.push('SESSION_SECRET_PREVIOUS must be the secret from before, or empty')
  if (isDemo()) problems.push('DEMO_MODE must be off, or everybody can log in without a password')
  if (read('SETUP_CODE').length < 12) problems.push('SETUP_CODE must have at least 12 characters, or a stranger could set up this server first')
  if (read('SMTP_URL')) {
    if (!['smtp:', 'smtps:'].includes(parsed(read('SMTP_URL'))?.protocol ?? '')) problems.push('SMTP_URL must begin with smtp:// or smtps://')
    if (!/^[^\r\n]*[^\s@<]+@[^\s@>]+>?$/.test(read('MAIL_FROM'))) problems.push('MAIL_FROM must be the address that mails come from')
  }
  return problems
}
