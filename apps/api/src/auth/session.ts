import { createHmac, timingSafeEqual } from 'node:crypto'

export const COOKIE = process.env['COOKIE_NAME'] ?? 'rappen_session'
export const SESSION_DAYS = 14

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
  return session.expires > now ? session : null
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return undefined
}
