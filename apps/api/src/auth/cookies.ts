import { randomBytes } from 'node:crypto'
import type { CookieOptions, Response } from 'express'
import { isOnline } from '../common/settings.js'
import { seedOf } from './passwords.js'
import { isSame, stamps } from './secrets.js'

/** On a server the browser itself makes sure that no other name or unprotected page can set these. */
const nameOf = (name: string) => (isOnline() ? `__Host-${name}` : name)
const sessionCookie = () => nameOf(process.env['COOKIE_NAME'] ?? 'rappen_session')
const deviceCookie = () => nameOf(`${process.env['COOKIE_NAME'] ?? 'rappen'}_device`)
const options = (): CookieOptions => ({ httpOnly: true, sameSite: 'strict', secure: isOnline(), path: '/' })

/** Which household of the open demo belongs to this browser. */
const houseCookie = () => nameOf('rappen_house')

const DAY = 86_400_000
/** For those who ask to stay logged in. */
export const SESSION_DAYS = 14
const DEVICE_DAYS = 365
const MOST_PEOPLE = 4

function read(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return undefined
}
export const tokenIn = (cookies: string | undefined) => read(cookies, sessionCookie())

export const houseIn = (cookies: string | undefined) => read(cookies, houseCookie())
export const rememberHouse = (response: Response, house: string) => void response.cookie(houseCookie(), house, { ...options(), maxAge: DAY })

/** A secret for a browser, and whether it keeps it when it closes. */
export interface Login {
  token: string
  stay: boolean
  /** Whom this browser has let in before, see `knownAs`. */
  known?: string
}
/** Its row in the database, for whoever opened it. */
export interface OpenedLogin extends Login { id: string; expires: Date }

/** Without a lifetime, the browser forgets the cookie when it closes. */
export function remember(response: Response, { token, stay, known }: Login) {
  response.cookie(sessionCookie(), token, { ...options(), ...(stay ? { maxAge: SESSION_DAYS * DAY } : {}) })
  if (known) rememberBrowser(response, known)
}
export const rememberBrowser = (response: Response, known: string) => void response.cookie(deviceCookie(), known, { ...options(), maxAge: DEVICE_DAYS * DAY })
export const forget = (response: Response) => void response.clearCookie(sessionCookie(), options())

// A browser that somebody has logged in with gets a mark for that person. It opens nothing.
// It gives this browser its own count of wrong tries, so strangers cannot keep people out, and it tells which browser is new.
// The mark contains the password's hash, so a new password makes all the others worthless.
interface Person { id: string; passwordHash: string | null; passwordMark: string | null }
/** The seal of today first, then the one of the previous secret, then those from before passwords were hashed anew. */
const sealsOf = (mark: string, person: Person) => [seedOf(person), person.passwordHash].flatMap((seed) => stamps('device', `${mark}:${person.id}:${seed}`))
/** A mark that a link from a mail has given. It helps with the password only: whoever reads the mail must not get new tries at the phone. */
const BY_MAIL = 'm-'
const LONGEST = 100
const NOBODY: Person = { id: '-', passwordHash: '-', passwordMark: null }
const marksIn = (cookies: string | undefined) => (read(cookies, deviceCookie()) ?? '').split('.').filter((entry) => entry && entry.length <= LONGEST).slice(0, MOST_PEOPLE)
const ownMark = (cookies: string | undefined, person: Person) =>
  marksIn(cookies).find((entry) => {
    const [mark = '', seal = ''] = entry.split('~')
    return sealsOf(mark, person).some((good) => isSame(seal, good))
  })
/** The name of this browser for this person if it helps with the password, or null. The same work is done for people who do not exist. */
export function knownForPassword(cookies: string | undefined, person: Person | null): string | null {
  const name = ownMark(cookies, person ?? NOBODY)?.split('~')[0]
  return (person && name) || null
}
/** The name of a browser in which this person has finished a login, or null when it is new to them. */
export function knownAs(cookies: string | undefined, person: Person | null): string | null {
  const name = knownForPassword(cookies, person)
  return name?.startsWith(BY_MAIL) ? null : name
}
/** The same mark with a seal of today. It helps with no more than before. */
export const sealAgain = (cookies: string | undefined, person: Person) => markKnown(cookies, person, !knownAs(cookies, person))
/** Keeps the marks of others who use the same browser. */
export function markKnown(cookies: string | undefined, person: Person, byMail = false): string {
  const own = ownMark(cookies, person)
  // Its name stays, and the seal is always one of today.
  const name = own?.split('~')[0]
  const mark = name && (byMail || !name.startsWith(BY_MAIL)) ? name : `${byMail ? BY_MAIL : ''}${randomBytes(9).toString('hex')}`
  return [`${mark}~${sealsOf(mark, person)[0]}`, ...marksIn(cookies).filter((entry) => entry !== own)].slice(0, MOST_PEOPLE).join('.')
}
