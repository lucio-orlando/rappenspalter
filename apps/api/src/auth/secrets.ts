import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

const secret = () => process.env['SESSION_SECRET']!

export const newToken = () => randomBytes(32).toString('base64url')
/** Enough for long random values. Passwords are hashed with argon2 instead. */
export const fingerprint = (value: string) => createHash('sha256').update(value).digest('hex')
/** Only this installation can make it. The purpose keeps one use from standing in for another. */
export const stamp = (purpose: string, value: string) => createHmac('sha256', secret()).update(`${purpose}:${value}`).digest('base64url')
export const isSame = (a: string, b: string) => timingSafeEqual(Buffer.from(fingerprint(a)), Buffer.from(fingerprint(b)))

/** Without letters and digits that look alike on a screen. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** Two groups of five, for people to write down. */
export const newCode = () => Array.from({ length: 11 }, (_, i) => (i === 5 ? '-' : LETTERS[randomInt(LETTERS.length)])).join('')
/** For codes that people can write down. They are short, so without the secret of this installation a fast computer could try them all. */
export const codeStamp = (kind: 'recovery' | 'invitation', typed: string) => stamp(kind, plainCode(typed))
export const plainCode = (typed: string) => typed.toUpperCase().replace(/[^A-Z0-9]/g, '')

const keyFor = () => Buffer.from(hkdfSync('sha256', secret(), '', 'second step', 32))
/** The owner is part of the seal, so it cannot be moved to somebody else in the database. */
export function seal(value: string, owner: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(), iv).setAAD(Buffer.from(owner))
  const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url')
}
/** Null when it was changed, or sealed with another secret. */
export function unseal(value: string, owner: string): string | null {
  const bytes = Buffer.from(value, 'base64url')
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyFor(), bytes.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(bytes.subarray(12, 28))
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
