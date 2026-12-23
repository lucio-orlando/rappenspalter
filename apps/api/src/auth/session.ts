import { createHmac, timingSafeEqual } from 'node:crypto'

export const COOKIE = process.env['COOKIE_NAME'] ?? 'rappen_session'
/** For those who ask to stay logged in. */
export const SESSION_DAYS = 14
/** Everybody else: how long nobody may do anything. */
export const IDLE_MINUTES = 15
/** The browser reports activity once a minute, so the server waits a little longer than the browser does. */
const SLACK_MINUTES = 2
export const expiresAt = (stay: boolean, now: number) => now + (stay ? SESSION_DAYS * 1440 : IDLE_MINUTES + SLACK_MINUTES) * 60_000

/** Also called at the start, so that a missing secret is noticed then and not at the first login. */
export const secret = () => {
  const value = process.env['SESSION_SECRET']
  if (!value || value.length < 32) throw new Error('SESSION_SECRET must have at least 32 characters')
  return value
}
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

export interface Session {
  userId: string
  version: number
  expires: number
  /** Asked to stay logged in. Otherwise the session ends without activity. */
  stay: boolean
}

export function sealSession(session: Session): string {
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url')
  return `${payload}.${sign(payload)}`
}

export function openSession(cookie: string | undefined, now: number): Session | null {
  const [payload, signature] = cookie?.split('.') ?? []
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  const session = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Session
  // Cookies from before this choice existed do not count any more.
  return session.expires > now && typeof session.stay === 'boolean' ? session : null
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return undefined
}
