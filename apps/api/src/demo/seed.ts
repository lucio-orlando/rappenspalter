import 'reflect-metadata'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { Type } from '@nestjs/common'
import { hash } from '@node-rs/argon2'
import {
  addDays, type CategoryKey, cleanMerchant, guessMapping, type ImportPlanItem, lastCompleteMonth, lastDay, type Month,
  monthOf, monthsUpTo, seededRandom, shiftMonth, type WorthAnswer,
} from '@rappen/core'
import { BillsService } from '../bills/bills.service.js'
import { CheckInService } from '../checkins/checkin.service.js'
import { Clock } from '../common/clock.js'
import { PrismaService, type Tx } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { createStandardCategories } from '../household/categories.service.js'
import { ImportService } from '../imports/import.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { LedgerWriter } from '../ledger/ledger.writer.js'
import { SharedCostsService } from '../shared-costs/shared-costs.service.js'
import { TagsService } from '../tags/tags.service.js'
import { DEMO_MONTHS, type DemoAccount, generateDemo } from './generate.js'
import { toBankCsv, toCamt053, toCardCsv } from './files.js'
import { demoEmail } from './people.js'

export const DEMO_PASSWORD = 'rappenspalter'

// Invented. The check digits are wrong on purpose, so these can never be somebody's account.
const IBANS = { joint: 'CH2609000000000000001', lea: 'CH9609000000000000002', marco: 'CH6909000000000000003' } as const

/** Things a household would have taught the app long ago. */
const TAUGHT: [text: string, category: CategoryKey, by: 'lea' | 'marco'][] = [
  ['LIVIA IMMOBILIEN AG MIETE', 'housing', 'lea'],
  ['A-WELLE ABO AARAU', 'transport-pass', 'marco'],
  ['KRAFTWERK GYM AARAU', 'leisure', 'marco'],
  ['BERGHAUS ALPSTEIN WASSERAUEN', 'travel', 'lea'],
  ['ZAHNARZTPRAXIS DR. FREI AARAU', 'health', 'lea'],
  ['COIFFEUR SALON MIA AARAU', 'other', 'lea'],
  ['UHREN BUCHER AARAU', 'gifts', 'lea'],
  ['GOLDSCHMIEDE HUBER LENZBURG', 'gifts', 'marco'],
]

/** Lea's and Marco's taste. Everything else gets a seeded shrug. */
const TASTE: Record<string, [lea: WorthAnswer, marco: WorthAnswer]> = {
  Starbucks: [0, 0],
  'Just Eat': [0, 1],
  Tibits: [2, 2],
  'Pizzeria da Enzo': [2, 2],
  Kitag: [2, 1],
  Zalando: [1, 0],
  'Digitec Galaxus': [0, 2],
  Migros: [2, 1],
  Coop: [1, 2],
}

export interface SeedOptions {
  /** Marco has already rated the latest month. Off for tests that play both sides. */
  marcoIsDone: boolean
  /** The id of the household, when there are several. */
  house?: string
}
/** Where the services come from. */
export interface Services { get: <T>(service: Type<T>) => T }

/** Everything, or one household. */
export const clearAll = (prisma: PrismaService, house?: string): Promise<void> => prisma.$transaction((tx) => clearIn(tx, house))

/** The same for somebody who already holds the lock of the household: another connection would wait for it forever. */
export async function clearIn(tx: Tx, house?: string): Promise<void> {
  const of = house ? { householdId: house } : {}
  // Children first: a category or a person in use refuses to be deleted.
  await tx.rating.deleteMany({ where: { user: of } })
  await tx.checkIn.deleteMany({ where: of })
  await tx.transaction.deleteMany({ where: of })
  await tx.rule.deleteMany({ where: of })
  await tx.experiment.deleteMany({ where: of })
  await tx.importBatch.deleteMany({ where: of })
  await tx.account.deleteMany({ where: of })
  await tx.household.deleteMany({ where: house ? { id: house } : {} })
}

export async function seedDemo(app: Services, options: SeedOptions = { marcoIsDone: true }) {
  const prisma = app.get(PrismaService)
  const today = app.get(Clock).today()
  const last = lastCompleteMonth(today)
  const passwordHash = await hash(DEMO_PASSWORD)
  const email = { lea: demoEmail('lea', options.house), marco: demoEmail('marco', options.house) }
  // All at once: a household without its people would never be recognised as one of the demo.
  const { id: householdId, users } = await prisma.household.create({
    data: { ...(options.house ? { id: options.house } : {}), name: 'Lea and Marco', users: { create: [{ email: email.lea, name: 'Lea', passwordHash }, { email: email.marco, name: 'Marco', passwordHash }] } },
    select: { id: true, users: { select: { id: true, email: true } } },
  })
  const viewer = (who: string): Viewer => ({ householdId, userId: users.find((u) => u.email === who)!.id, language: 'en' })
  const [lea, marco] = [viewer(email.lea), viewer(email.marco)]
  const viewers = { lea, marco }

  const categories = await createStandardCategories(prisma, householdId)
  const category = (key: CategoryKey) => categories.get(key)!

  const account = async (name: string, kind: 'BANK' | 'CARD', ownerId: string | null, iban: string | null) =>
    (await prisma.account.create({ data: { householdId, name, kind, ownerId, iban, currency: 'CHF' }, select: { id: true } })).id
  const accounts: Record<DemoAccount, string> = {
    joint: await account('Household account', 'BANK', null, IBANS.joint),
    lea: await account('Lea’s account', 'BANK', lea.userId, IBANS.lea),
    visa: await account('Lea’s Visa', 'CARD', lea.userId, null),
    marco: await account('Marco’s account', 'BANK', marco.userId, IBANS.marco),
  }

  for (const [text, key, by] of TAUGHT) {
    const shop = cleanMerchant(text)
    const merchant = await prisma.merchant.upsert({
      where: { householdId_key: { householdId, key: shop.key } },
      create: { householdId, key: shop.key, name: shop.name },
      update: {},
      select: { id: true },
    })
    await prisma.rule.create({ data: { householdId, userId: viewers[by].userId, merchantId: merchant.id, categoryId: category(key) } })
  }

  // 14 months go through the same import as any other file.
  const all = generateDemo(last)
  const months = monthsUpTo(last, DEMO_MONTHS)
  const past = (name: DemoAccount) => all.filter((r) => r.account === name && r.date <= lastDay(last))
  const imports = app.get(ImportService)
  const load = (viewer: Viewer, name: DemoAccount, fileName: string, content: Buffer, encoding: 'utf-8' | 'windows-1252' | null) => {
    const mapping = encoding && guessMapping(new TextDecoder(encoding).decode(content), encoding, { isCard: name === 'visa' })
    const plan: ImportPlanItem[] = [{ accountId: accounts[name], mapping }]
    return imports.run(viewer, [{ name: fileName, content }], plan, true)
  }
  await load(lea, 'joint', 'household-account.xml', toCamt053(IBANS.joint, past('joint')), null)
  await load(lea, 'lea', 'lea-account.csv', toBankCsv('Privatkonto Lea Brunner', past('lea')), 'windows-1252')
  await load(lea, 'visa', 'lea-visa.csv', toCardCsv(past('visa')), 'utf-8')
  await load(marco, 'marco', 'marco-account.xml', toCamt053(IBANS.marco, past('marco')), null)

  // Decisions people made by hand
  const reader = app.get(LedgerReader)
  const writer = app.get(LedgerWriter)
  const find = async (viewer: Viewer, text: string) => (await reader.rows(viewer, { text })).map((r) => r.id)
  await writer.setVisibility(lea, await find(lea, 'COIFFEUR SALON MIA'), 'TOTAL_ONLY')
  await writer.setVisibility(lea, await find(lea, 'UHREN BUCHER'), 'HIDDEN')
  await writer.setVisibility(marco, await find(marco, 'STEAMGAMES'), 'TOTAL_ONLY')
  await writer.setVisibility(marco, await find(marco, 'GOLDSCHMIEDE'), 'HIDDEN')
  const [coopCity] = await find(lea, 'COOP CITY')
  await writer.setSplits(lea, coopCity!, [
    { amount: -4890, categoryId: category('household') },
    { amount: -3470, categoryId: category('groceries') },
    { amount: -3500, categoryId: category('gifts') },
  ])

  // The week in the mountains: booked a month ahead, then the train and the hut.
  const tags = app.get(TagsService)
  const trip = (await Promise.all(['BOOKING.COM', 'SBB MOBILE', 'BERGHAUS ALPSTEIN'].map((text) => reader.rows(lea, { text })))).flat()
  const tripRows = trip.filter((r) => !r.rawText.includes('SBB') || r.amount === -21_400).map((r) => r.id)
  await tags.setRows(lea, (await tags.create(lea, 'Weekend in the mountains')).id, { add: tripRows, remove: [] })

  // One limit that the last month went over, and two with room.
  for (const [key, limit] of [['leisure', 20_000], ['groceries', 120_000], ['restaurants', 45_000]] as const) {
    await prisma.category.update({ where: { id: category(key) }, data: { limit } })
  }

  // A holiday to save for, seven months ahead.
  await prisma.savingsGoal.create({ data: { householdId, name: 'Holiday in Italy', amount: 300_000, saved: 90_000, month: shiftMonth(monthOf(today), 7) } })

  // Half each since the third last month, a present that was only for Marco, and part of it paid back.
  const shared = app.get(SharedCostsService)
  const since = `${months.at(-3)}-01`
  await shared.choose(lea, { way: 'half', from: since, eachOwn: [] })
  const present = (await reader.rows(lea, { text: 'ZALANDO', from: since })).find((r) => r.amount < 0)!
  await shared.setPaidFor(lea, [present.id], 'PARTNER')
  const { balance } = await shared.get(lea)
  await shared.settle(lea, { amount: Math.max(1, Math.round(Math.abs(balance) / 200)) * 100, byMe: balance < 0, date: `${months.at(-1)}-03` })

  await seedPlans(app, lea, marco, months, category)
  await seedCheckIns(app, lea, marco, months, options)
  return { householdId, lea, marco, accounts, months, today }
}

async function seedPlans(app: Services, lea: Viewer, marco: Viewer, months: Month[], category: (key: CategoryKey) => string) {
  const prisma = app.get(PrismaService)
  const bills = app.get(BillsService)
  const { series } = await bills.bills(lea)
  const keyOf = (name: string) => series.find((s) => s.merchantName.startsWith(name))?.key ?? null
  // The gym and one subscription stay open as "is this a bill?" questions.
  for (const s of series) {
    if (!/^(Kraftwerk|Headspace)/.test(s.merchantName)) await bills.decide(lea, s.key, 'CONFIRMED')
  }
  const month = (index: number) => months[index]!
  const last = months.at(-1)!
  await bills.addContract(lea, {
    name: 'Swisscom mobile plan', endDate: lastDay(shiftMonth(last, 3)), noticeValue: 1, noticeUnit: 'months', seriesKey: keyOf('Swisscom'),
  })
  await bills.addContract(marco, {
    name: 'Household insurance', endDate: lastDay(shiftMonth(last, 10)), noticeValue: 3, noticeUnit: 'months', seriesKey: keyOf('Die Mobiliar'),
  })
  await bills.addContract(lea, { name: 'Disney+', endDate: lastDay(month(11)), noticeValue: 0, noticeUnit: 'days', seriesKey: keyOf('Disney') })
  await prisma.contract.updateMany({ where: { householdId: lea.householdId, name: 'Disney+' }, data: { cancelledOn: `${month(11)}-03` } })

  const experiment = (title: string, categoryId: string, start: Month, watched: string[]) =>
    prisma.experiment.create({
      data: {
        householdId: lea.householdId, title, categoryId, status: 'RUNNING', startMonth: start, watchedCategoryIds: watched, decidedOn: `${start}-01`,
      },
    })
  await experiment('No restaurant lunches on weekdays', category('restaurants'), month(3), [category('groceries')])
  await experiment('Takeaway only on Fridays', category('restaurants'), month(6), [category('groceries')])
  await experiment('Sleep on it before buying online', category('shopping'), month(12), [category('household')])

  const worth = async (name: string, l: WorthAnswer | null, m: WorthAnswer | null) => {
    const key = keyOf(name)
    if (key && l !== null) await bills.answerWorth(lea, key, l)
    if (key && m !== null) await bills.answerWorth(marco, key, m)
  }
  await worth('Headspace', 0, 0)
  await worth('Netflix', 2, 1)
  await worth('Spotify', null, 2)
}

async function seedCheckIns(app: Services, lea: Viewer, marco: Viewer, months: Month[], options: SeedOptions) {
  const prisma = app.get(PrismaService)
  const checkIns = app.get(CheckInService)
  const random = seededRandom(77)
  const goals = ['Cook on Sundays for Monday', 'Cancel what nobody watches', 'One no-spend weekend', 'Bring lunch twice a week', 'Compare the phone plans', 'Keep Fridays for takeaway']
  const answer = async (viewer: Viewer, who: 0 | 1, month: Month) => {
    const { purchases } = await checkIns.goTo(viewer, month, 'rate')
    const mine = await prisma.checkIn.findUniqueOrThrow({ where: { userId_month: { userId: viewer.userId, month } }, select: { id: true } })
    await prisma.rating.createMany({
      data: purchases.map(({ row }) => ({
        userId: viewer.userId,
        transactionId: row.id,
        checkInId: mine.id,
        score: TASTE[row.merchantName]?.[who] ?? [2, 1, 1, 0][Math.floor(random() * 4)]!,
      })),
    })
    const ratedAt = new Date(`${addDays(lastDay(month), 4 + who)}T19:30:00Z`)
    await prisma.checkIn.update({ where: { id: mine.id }, data: { ratedAt } })
    return { id: mine.id, ratedAt }
  }
  const closed = months.slice(-8, -1)
  for (const [index, month] of closed.entries()) {
    const first = await answer(lea, 0, month)
    const second = await answer(marco, 1, month)
    await prisma.checkIn.updateMany({ where: { id: { in: [first.id, second.id] } }, data: { step: 'done', finishedAt: second.ratedAt } })
    await prisma.checkIn.update({ where: { id: second.id }, data: { goal: goals[index % goals.length]! } })
  }
  if (options.marcoIsDone) await answer(marco, 1, months.at(-1)!)
}

/** Files to try the import with: they continue where the demo stops and overlap with its last days. */
export async function writeSamples(directory: string, today: string): Promise<string[]> {
  const last = lastCompleteMonth(today)
  const next = shiftMonth(last, 1)
  const newest = [`${next}-20`, addDays(today, -1)].sort()[0]!
  const all = generateDemo(last)
  const rows = (account: DemoAccount, from: string, to = newest) => all.filter((r) => r.account === account && r.date >= from && r.date <= to)
  const files: Record<string, Buffer> = {
    'household-account.camt053.xml': toCamt053(IBANS.joint, rows('joint', `${last}-20`), true),
    'household-account-overlap.camt053.xml': toCamt053(IBANS.joint, rows('joint', `${last}-28`)),
    'lea-account.csv': toBankCsv('Privatkonto Lea Brunner', rows('lea', `${last}-20`)),
    'lea-visa.csv': toCardCsv(rows('visa', `${last}-20`)),
    'marco-account.csv': toBankCsv('Privatkonto Marco Keller', rows('marco', `${last}-20`)),
  }
  await mkdir(directory, { recursive: true })
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(directory, name), content)
  return Object.keys(files)
}
