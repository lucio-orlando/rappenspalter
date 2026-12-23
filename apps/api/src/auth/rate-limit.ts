import { Injectable } from '@nestjs/common'

const WINDOW = 15 * 60_000
const BY_EMAIL = 5
const BY_ADDRESS = 30

/** Counts login attempts in memory. Enough for one process and one household. */
@Injectable()
export class LoginRateLimit {
  private readonly failures = new Map<string, number[]>()

  /**
   * Takes a place before the password is checked, and only a correct password gives it back.
   * Counting afterwards would let any number of guesses through that arrive together.
   */
  attempt(email: string, address: string, now = Date.now()): boolean {
    for (const [key, times] of this.failures) {
      const recent = times.filter((t) => now - t < WINDOW)
      if (recent.length) this.failures.set(key, recent)
      else this.failures.delete(key)
    }
    const [byEmail, byAddress] = [this.failures.get(`e:${email}`) ?? [], this.failures.get(`a:${address}`) ?? []]
    if (byEmail.length >= BY_EMAIL || byAddress.length >= BY_ADDRESS) return false
    this.failures.set(`e:${email}`, [...byEmail, now])
    this.failures.set(`a:${address}`, [...byAddress, now])
    return true
  }

  succeeded(email: string, address: string) {
    this.failures.delete(`e:${email}`)
    this.failures.get(`a:${address}`)?.pop()
  }
}
