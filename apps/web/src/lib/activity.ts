import { api } from './api.ts'

// Shared by all windows of this browser: somebody busy in one of them is not away in the others.
const KEY = 'rappen-active'
const REPORT_EVERY = 60_000

export const lastActivity = () => Number(localStorage.getItem(KEY)) || 0
export const noteActivity = () => localStorage.setItem(KEY, String(Date.now()))

let reported = 0
let report: Promise<void> = Promise.resolve()

/** Tells the server that somebody is there, once a minute at most. */
export function reportActivity(): Promise<void> {
  if (Date.now() - reported < REPORT_EVERY) return Promise.resolve()
  reported = Date.now()
  report = api.post('/auth/active')
  return report
}

/** For requests that bring a new session: no answer about the old one may arrive after theirs. */
export async function withoutReports<T>(run: () => Promise<T>): Promise<T> {
  await report.catch(() => null)
  reported = Date.now()
  return run()
}
