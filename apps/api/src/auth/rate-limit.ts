import { Injectable } from '@nestjs/common'

const WINDOW = 15 * 60_000
const BY_EMAIL = 5
const BY_ADDRESS = 30

/** Counts failed logins in memory. Enough for one process and one household. */
@Injectable()
export class LoginRateLimit {
  private readonly failures = new Map<string, number[]>()

  private recent(key: string, now: number) {
    const times = (this.failures.get(key) ?? []).filter((t) => now - t < WINDOW)
    if (times.length) this.failures.set(key, times)
    else this.failures.delete(key)
    return times.length
  }
  isBlocked(email: string, address: string, now = Date.now()): boolean {
    return this.recent(`e:${email}`, now) >= BY_EMAIL || this.recent(`a:${address}`, now) >= BY_ADDRESS
  }
  failed(email: string, address: string, now = Date.now()) {
    for (const key of [`e:${email}`, `a:${address}`]) this.failures.set(key, [...(this.failures.get(key) ?? []), now])
  }
  succeeded(email: string) {
    this.failures.delete(`e:${email}`)
  }
}
