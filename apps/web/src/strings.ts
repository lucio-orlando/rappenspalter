import { language } from './lib/language.ts'
import * as english from './strings/en.ts'
import { capital, type Dates } from './strings/format.ts'

/** Only the chosen language is loaded. Choosing another one loads the page again, so nothing here ever changes. */
const others = {
  de: () => import('./strings/de.ts'), it: () => import('./strings/it.ts'), es: () => import('./strings/es.ts'), fr: () => import('./strings/fr.ts'),
}
const chosen: { t: english.Words; calendar: Dates } = language === 'en' ? english : await others[language]()

export const t = chosen.t
export { chf, chfExact, plainAmount } from './strings/format.ts'
export const { day, dayYear, dayShort } = chosen.calendar
/** On their own, months start with a capital. In a sentence, not every language does that. */
export const monthYear = (month: string) => capital(chosen.calendar.monthYear(month))
export const monthName = (month: string) => capital(chosen.calendar.monthName(month))
export const monthShort = (month: string) => capital(chosen.calendar.monthShort(month))
export const periodName = (period: string) => capital(chosen.calendar.periodName(period))
