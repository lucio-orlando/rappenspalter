import { hash as argon2, verify } from '@node-rs/argon2'
import { AppError } from '../common/errors.js'
import { isServer, passwordMinimum } from '../common/settings.js'
import { fingerprint } from './secrets.js'

/** 64 MB and three passes. Under half a second on a small server, and expensive for somebody who has stolen the hashes. */
const COST = { memoryCost: 65_536, timeCost: 3, parallelism: 1 }
const isStrong = (hash: string) => hash.includes(`$m=${COST.memoryCost},t=${COST.timeCost},p=${COST.parallelism}$`)

/** So many at once fit into the memory of the api, next to everything else. */
const AT_ONCE = 3
let running = 0
/** Strangers wait apart, so that however many come, whoever is known here is next. */
const lines = { known: { most: 20, waiting: [] as (() => void)[] }, stranger: { most: 10, waiting: [] as (() => void)[] } }
type Who = keyof typeof lines
/** Others wait in line. When it is too long, they are sent away: that is better than an app that dies for everybody. */
async function inLine<T>(who: Who, work: () => Promise<T>): Promise<T> {
  if (running >= AT_ONCE) {
    const { most, waiting } = lines[who]
    if (waiting.length >= most) throw new TooBusy()
    // Whoever leaves hands over the place, so the count stays as it is.
    await new Promise<void>((next) => waiting.push(next))
  } else running++
  try {
    return await work()
  } finally {
    const next = lines.known.waiting.shift() ?? lines.stranger.waiting.shift()
    if (next) next()
    else running--
  }
}

/** Nothing was checked, so it must not count as a try. */
export class TooBusy extends AppError {
  constructor() {
    super('too-many-attempts')
  }
}

/** Keyboards send an ü as one sign or as two. Here both are the same. */
const plain = (password: string) => password.normalize('NFKC')
export const hashPassword = (password: string) => inLine('known', () => argon2(plain(password), COST))

/** Compared against when there is nobody, and next to a hash of the other strength. So every case takes equally long. */
const decoys = { strong: argon2('no such person', COST), weak: argon2('no such person') }
/** "outdated": right, but it should be hashed anew. */
export async function isPassword(passwordHash: string | null | undefined, password: string, who: Who): Promise<boolean | 'outdated'> {
  const strong = passwordHash && isStrong(passwordHash) ? passwordHash : await decoys.strong
  const weak = passwordHash && !isStrong(passwordHash) ? passwordHash : await decoys.weak
  const fits = async (typed: string) => {
    const [a, b] = [await verify(strong, typed), await verify(weak, typed)]
    return !!passwordHash && (passwordHash === strong ? a : b)
  }
  return inLine(who, async () => {
    if (await fits(plain(password))) return passwordHash === strong || 'outdated'
    // Stored before all forms were the same.
    return plain(password) !== password && (await fits(password)) && 'outdated'
  })
}

interface WithPassword { passwordHash: string | null; passwordMark?: string | null }
/**
 * The same for as long as somebody keeps their password, also when it is hashed anew.
 * Only a fingerprint of the first hash: with the hash itself in the database, the stronger one next to it would be for nothing.
 */
export const seedOf = ({ passwordHash, passwordMark }: WithPassword) => passwordMark ?? (passwordHash && fingerprint(passwordHash))
/** To be stored together: whatever was known with the password before is worthless now. */
export const newPassword = (passwordHash: string) => ({ passwordHash, passwordMark: null })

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
export async function isWeak(typed: string, personal: (string | null)[]): Promise<boolean> {
  const password = plain(typed)
  if (password.length < passwordMinimum()) return true
  if (!isServer()) return false
  judge ??= loadJudge()
  const own = personal.flatMap((word) => (word ? [word, ...word.split(/[@.\s]+/)] : []))
  return (await judge)(password, [...CLOSE_BY, ...own]) < GOOD_ENOUGH
}
export async function refuseWeak(password: string, ...personal: (string | null)[]) {
  if (await isWeak(password, personal)) throw new AppError('password-weak')
}
