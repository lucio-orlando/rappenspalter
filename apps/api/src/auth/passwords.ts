import { hash as argon2, verify } from '@node-rs/argon2'
import { AppError } from '../common/errors.js'
import { isServer, passwordMinimum } from '../common/settings.js'

export const hashPassword = (password: string) => argon2(password)

/** Compared against when there is nobody, so both cases take equally long. */
const decoy = argon2('no such person')
export const isPassword = async (passwordHash: string | null | undefined, password: string) => (await verify(passwordHash ?? (await decoy), password)) && !!passwordHash

/** The highest of the scale: more than ten thousand million tries. One below would let "Passwort123!" through. */
const GOOD_ENOUGH = 4
/** What people here think of first, and no word list from abroad has. */
const CLOSE_BY = ['rappenspalter', 'schweiz', 'suisse', 'svizzera', 'zürich', 'zuerich', 'bern', 'basel', 'luzern', 'winterthur', 'lausanne', 'genève', 'geneve', 'lugano', 'helvetia', 'matterhorn', 'grüezi', 'gruezi']
/** The word lists are large, so only a server loads them. */
let judge: Promise<(password: string, personal: string[]) => number> | null = null
const loadJudge = async () => {
  const [{ ZxcvbnFactory }, common, en, de] = await Promise.all([import('@zxcvbn-ts/core'), import('@zxcvbn-ts/language-common'), import('@zxcvbn-ts/language-en'), import('@zxcvbn-ts/language-de')])
  const zxcvbn = new ZxcvbnFactory({ graphs: common.adjacencyGraphs, dictionary: { ...common.dictionary, ...en.dictionary, ...de.dictionary } })
  return (password: string, personal: string[]) => zxcvbn.check(password, personal).score
}

/** Nothing is asked outside: the word lists come with the app. */
export async function isWeak(password: string, personal: (string | null)[]): Promise<boolean> {
  if (password.length < passwordMinimum()) return true
  if (!isServer()) return false
  judge ??= loadJudge()
  const own = personal.flatMap((word) => (word ? [word, ...word.split(/[@.\s]+/)] : []))
  return (await judge)(password, [...CLOSE_BY, ...own]) < GOOD_ENOUGH
}
export async function refuseWeak(password: string, ...personal: (string | null)[]) {
  if (await isWeak(password, personal)) throw new AppError('password-weak')
}
