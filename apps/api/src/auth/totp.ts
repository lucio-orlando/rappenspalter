import { createHmac, randomBytes } from 'node:crypto'

// RFC 6238 with what every authenticator app expects: SHA-1, six digits, half a minute.
const SECONDS = 30
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export const newKey = () => Array.from(randomBytes(32), (byte) => BASE32[byte % 32]).join('')
const bytesOf = (key: string) => Buffer.from(Array.from(key, (letter) => BASE32.indexOf(letter).toString(2).padStart(5, '0')).join('').match(/.{8}/g)!.map((bits) => Number.parseInt(bits, 2)))

const stepAt = (time: number) => Math.floor(time / 1000 / SECONDS)
function codeOf(key: string, step: number): string {
  const count = Buffer.alloc(8)
  count.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', bytesOf(key)).update(count).digest()
  return String((mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
export const codeAt = (key: string, time: number) => codeOf(key, stepAt(time))

/** Which half minute a code belongs to. The one before and the one after count too, because clocks differ. */
export function stepOf(key: string, code: string, time: number): number | null {
  const now = stepAt(time)
  return [now, now - 1, now + 1].find((step) => codeOf(key, step) === code) ?? null
}

export const addressFor = (key: string, email: string) => `otpauth://totp/Rappenspalter:${encodeURIComponent(email)}?secret=${key}&issuer=Rappenspalter`
