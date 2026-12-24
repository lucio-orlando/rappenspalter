import type { CookieOptions, Response } from 'express'
import { isServer } from '../common/settings.js'
import { isSame, stamp } from './secrets.js'

/** On a server the browser itself makes sure that no other name or unprotected page can set these. */
const nameOf = (name: string) => (isServer() ? `__Host-${name}` : name)
const sessionCookie = () => nameOf(process.env['COOKIE_NAME'] ?? 'rappen_session')
const deviceCookie = () => nameOf(`${process.env['COOKIE_NAME'] ?? 'rappen'}_device`)
const options = (): CookieOptions => ({ httpOnly: true, sameSite: 'strict', secure: isServer(), path: '/' })

const DAY = 86_400_000
/** For those who ask to stay logged in. */
export const SESSION_DAYS = 14
const DEVICE_DAYS = 365

function read(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return undefined
}
export const tokenIn = (cookies: string | undefined) => read(cookies, sessionCookie())

/** A secret for a browser, and whether it keeps it when it closes. */
export interface Login {
  token: string
  stay: boolean
  /** Whom this browser has let in before, see `isKnown`. */
  known?: string
}

/** Without a lifetime, the browser forgets the cookie when it closes. */
export function remember(response: Response, { token, stay, known }: Login) {
  response.cookie(sessionCookie(), token, { ...options(), ...(stay ? { maxAge: SESSION_DAYS * DAY } : {}) })
  if (known) response.cookie(deviceCookie(), known, { ...options(), maxAge: DEVICE_DAYS * DAY })
}
export const forget = (response: Response) => void response.clearCookie(sessionCookie(), options())

// A browser that somebody has logged in with gets a mark for that person. It opens nothing.
// It gives them their own count of wrong tries, so strangers cannot keep them out, and it tells which browser is new.
const markOf = (userId: string) => stamp('device', userId)
const marksIn = (cookies: string | undefined) => (read(cookies, deviceCookie()) ?? '').split('.').filter(Boolean).slice(0, 4)
export const isKnown = (cookies: string | undefined, userId: string) => marksIn(cookies).some((mark) => isSame(mark, markOf(userId)))
export const markKnown = (cookies: string | undefined, userId: string) => [markOf(userId), ...marksIn(cookies).filter((mark) => mark !== markOf(userId))].slice(0, 4).join('.')
