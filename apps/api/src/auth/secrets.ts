import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

export const currentSecret = () => process.env['SESSION_SECRET']!
/** Only during a planned change. Things made with it still open, and nothing new is made with it. */
export const previousSecret = () => process.env['SESSION_SECRET_PREVIOUS']?.trim() || null
const secrets = () => [currentSecret(), previousSecret()].filter((s) => s !== null)

export const newToken = () => randomBytes(32).toString('base64url')
/** Enough for long random values. Passwords are hashed with argon2 instead. */
export const fingerprint = (value: string) => createHash('sha256').update(value).digest('hex')
/** Only this installation can make it. The purpose keeps one use from standing in for another. */
const stampWith = (secret: string, purpose: string, value: string) => createHmac('sha256', secret).update(`${purpose}:${value}`).digest('base64url')
export const stamp = (purpose: string, value: string) => stampWith(currentSecret(), purpose, value)
/** To find what was made earlier: the stamp of today first, then the one of the previous secret. */
export const stamps = (purpose: string, value: string) => secrets().map((secret) => stampWith(secret, purpose, value))
/** Tells secrets apart, and says nothing about them. */
export const secretName = (secret: string) => stampWith(secret, 'name', '').slice(0, 12)
/** The names of those that still count. */
export const secretNames = () => secrets().map(secretName)
export const isSame = (a: string, b: string) => timingSafeEqual(Buffer.from(fingerprint(a)), Buffer.from(fingerprint(b)))

/** Without letters and digits that look alike on a screen. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Two groups of five, for people to write down. */
export const newCode = () => Array.from({ length: 11 }, (_, i) => (i === 5 ? '-' : LETTERS[randomInt(LETTERS.length)])).join('')
/** For codes that people can write down. They are short, so without the secret of this installation a fast computer could try them all. */
export const codeStamp = (kind: 'recovery' | 'invitation', typed: string) => stamp(kind, plainCode(typed))
export const codeStamps = (kind: 'recovery' | 'invitation', typed: string) => stamps(kind, plainCode(typed))
export const plainCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '')

const keyFor = (secret: string) => Buffer.from(hkdfSync('sha256', secret, '', 'second step', 32))
/** The owner is part of the seal, so it cannot be moved to somebody else in the database. */
export function seal(value: string, owner: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(currentSecret()), iv).setAAD(Buffer.from(owner))
  const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url')
}
/** False while it only opens with the previous secret. */
export const isSealedNow = (value: string, owner: string) => unseal(value, owner, [currentSecret()]) !== null
/** Null when it was changed, or sealed with another secret. */
export function unseal(value: string, owner: string, with_ = secrets()): string | null {
  const bytes = Buffer.from(value, 'base64url')
  for (const secret of with_) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', keyFor(secret), bytes.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(bytes.subarray(12, 28))
      return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')
    } catch {
      // Not with this one.
    }
  }
  return null
}
