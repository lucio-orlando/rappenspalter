import { isLanguage, type Language } from '@rappen/core'
import { api } from './api.ts'

const KEY = 'language'
/** Somebody picked it before logging in. It then counts for their account. */
const PICKED = 'language-picked'

const saved = localStorage.getItem(KEY)
/** What this page is written in. English until somebody chooses. */
export const language: Language = isLanguage(saved) ? saved : 'en'
document.documentElement.lang = language === 'es' ? 'es' : `${language}-CH`

/** Goes on in this language. The page starts again, so nothing that runs has to change its words. */
export async function follow(next: Language): Promise<void> {
  if (next === language) return
  localStorage.setItem(KEY, next)
  location.reload()
  // Nothing should be drawn in the old language any more.
  await new Promise(() => {})
}

const keep = (next: Language) => api.put('/auth/language', { language: next })

/** By somebody who is logged in. */
export async function choose(next: Language) {
  await keep(next)
  await follow(next)
}
/** On the login page or in the first step of the setup. */
export function pick(next: Language) {
  pickedNow()
  void follow(next)
}
/** A new account takes the language it was made in. */
export const pickedNow = () => sessionStorage.setItem(PICKED, 'yes')
/** After a login: what was picked just before moves to the account. */
export async function keepPicked() {
  if (sessionStorage.getItem(PICKED)) await keep(language)
  sessionStorage.removeItem(PICKED)
}
