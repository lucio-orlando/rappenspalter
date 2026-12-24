import type { INestApplicationContext } from '@nestjs/common'
import { hash } from '@node-rs/argon2'
import { guessMapping, lastCompleteMonth, lastDay, monthsUpTo, type ParsedRow, shiftMonth } from '@rappen/core'
import { BillsService } from '../bills/bills.service.js'
import { CheckInService } from '../checkins/checkin.service.js'
import { Clock } from '../common/clock.js'
import { PrismaService } from '../common/prisma.service.js'
import { createStandardCategories } from '../household/categories.service.js'
import { ImportService } from '../imports/import.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { TagsService } from '../tags/tags.service.js'
import { SharedCostsService } from '../shared-costs/shared-costs.service.js'
import { toBankCsv } from './files.js'

const LONG_SHOP = 'DONAUDAMPFSCHIFFFAHRTSGESELLSCHAFTSKAPITAENSMUETZENMANUFAKTUR HINTERTUPFINGEN'
const WORDY_SHOP = 'GENOSSENSCHAFT FUER GEMEINSCHAFTLICHES WOHNEN UND ARBEITEN AM OBEREN STADTGRABEN'

/** Only for tests: a household where every name and every amount is as long as it gets, and one with nothing at all. */
export async function seedExtremes(app: INestApplicationContext): Promise<void> {
  const prisma = app.get(PrismaService)
  const passwordHash = await hash('extremes')
  const last = lastCompleteMonth(app.get(Clock).today())
  const household = async (name: string, people: [email: string, name: string][]) => {
    const { id: householdId } = await prisma.household.create({ data: { name } })
    await createStandardCategories(prisma, householdId)
    const viewers = []
    for (const [email, person] of people) viewers.push({ householdId, userId: (await prisma.user.create({ data: { householdId, email: `${email}@example.com`, name: person, passwordHash } })).id, language: 'en' as const })
    return viewers
  }
  await household('Nothing yet', [['noa', 'Noa'], ['kim', 'Kim']])

  const [maxi, partner] = await household('Long', [['maxi', 'Maximiliana-Alexandra'], ['bartholomaeus', 'Bartholomäus-Ferdinand']])
  if (!maxi || !partner) return
  const account = await prisma.account.create({
    data: { householdId: maxi.householdId, name: 'Gemeinsames Haushalts- und Liegenschaftskonto Obere Vorstadt', kind: 'BANK', ownerId: null, iban: 'CH4309000000000000009', currency: 'CHF' },
  })
  const months = monthsUpTo(last, 8)
  const rows = months.flatMap((month, i): ParsedRow[] =>
    ([
      [1, -1_234_550, `DAUERAUFTRAG ${WORDY_SHOP}`],
      [5, -128_990, `LSV ${LONG_SHOP}`],
      [9, -345_670 - i * 1111, `KARTENKAUF ${LONG_SHOP} FILIALE BAHNHOF`],
      [10, -345_670 - i * 1111, `KARTENKAUF ${LONG_SHOP} FILIALE BAHNHOF`],
      [14, -98_765 * (i + 1), 'TWINT ZAHLUNG HOCHSPEZIALISIERTE KLEINTIERPRAXIS UND TIERPHYSIOTHERAPIE'],
      [18, -1_500_000 - i * 70_000, 'KARTENKAUF COOP PRONTO 4417 UNTERENTFELDEN'],
      [25, 12_345_678, 'SALAER INTERNATIONALE RUECKVERSICHERUNGSGESELLSCHAFT'],
    ] as const).map(([day, amount, text]) => ({ date: `${month}-${String(day).padStart(2, '0')}`, amount, text, bankRef: null, currency: 'CHF' })),
  )
  const content = toBankCsv('Long', rows)
  await app.get(ImportService).run(maxi, [{ name: 'kontoauszug-gemeinsames-haushalts-und-liegenschaftskonto-obere-vorstadt-2026.csv', content }],
    [{ accountId: account.id, mapping: guessMapping(content.toString('latin1'), 'windows-1252', { isCard: false }) }], true)

  // Forty letters, the longest a tag can be.
  const tags = app.get(TagsService)
  const tagged = (await app.get(LedgerReader).rows(maxi, { type: 'spending', text: LONG_SHOP })).map((r) => r.id)
  if (!tagged.length) throw new Error('No rows for the longest tag')
  await tags.setRows(maxi, (await tags.create(maxi, 'Familienferienwohnungsbesichtigungsreise')).id, { add: tagged, remove: [] })

  // Sixty letters without a space, the longest name and the largest amount a savings goal can have.
  await prisma.savingsGoal.create({
    data: { householdId: maxi.householdId, name: 'Liegenschaftsunterhaltsruecklagenkontoeinzahlungsvorhabenfonds'.slice(0, 60), amount: 2_000_000_000, saved: 1_234_567_890, month: shiftMonth(last, 8) },
  })

  const bills = app.get(BillsService)
  const { series } = await bills.bills(maxi)
  for (const s of series.slice(1)) await bills.decide(maxi, s.key, 'CONFIRMED')
  await bills.addContract(maxi, {
    name: 'Rechtsschutzversicherung Privat Verkehr Premium Plus Familie', endDate: lastDay(shiftMonth(last, 4)), noticeValue: 2, noticeUnit: 'months', seriesKey: series[1]?.key ?? null,
  })
  const shopping = await prisma.category.findFirstOrThrow({ where: { householdId: maxi.householdId, key: 'shopping' } })
  await prisma.experiment.create({
    data: {
      householdId: maxi.householdId, title: 'Keine Spontankäufe mehr bei Kapitänsmützenmanufakturen ausserhalb des Kantons', categoryId: shopping.id,
      status: 'RUNNING', startMonth: months[4]!, watchedCategoryIds: [], decidedOn: `${months[4]!}-01`,
    },
  })

  // Costs shared over all the months, paid from an own account of the one with the longer name. The amounts stay
  // below the joint account's, so that the other screens keep their widths.
  const own = await prisma.account.create({ data: { householdId: maxi.householdId, name: 'Konto für den Grosseinkauf', kind: 'BANK', ownerId: partner.userId, currency: 'CHF' } })
  const paid = toBankCsv('Own', months.map((month): ParsedRow => ({ date: `${month}-12`, amount: -1_234_567, text: 'KARTENKAUF KUCHENGROSSHANDEL HINTERTUPFINGEN', bankRef: null, currency: 'CHF' })))
  await app.get(ImportService).run(partner, [{ name: 'eigenes-konto.csv', content: paid }], [{ accountId: own.id, mapping: guessMapping(paid.toString('latin1'), 'windows-1252', { isCard: false }) }], true)
  const shared = app.get(SharedCostsService)
  await shared.choose(maxi, { way: 'half', from: `${months[0]!}-01`, eachOwn: [] })
  await shared.settle(maxi, { amount: 1_234_500, byMe: true, date: `${months.at(-1)!}-20` })

  // One finished check-in, so that there are results and a goal to look at.
  const checkIns = app.get(CheckInService)
  const reader = app.get(LedgerReader)
  for (const [index, viewer] of [maxi, partner].entries()) {
    const { purchases } = await checkIns.goTo(viewer, months.at(-2)!, 'rate')
    const visible = new Set((await reader.rows(viewer)).map((r) => r.id))
    const mine = await prisma.checkIn.findUniqueOrThrow({ where: { userId_month: { userId: viewer.userId, month: months.at(-2)! } } })
    await prisma.rating.createMany({ data: purchases.filter(({ row }) => visible.has(row.id)).map(({ row }, i) => ({ userId: viewer.userId, transactionId: row.id, checkInId: mine.id, score: (i + index) % 3 })) })
    await prisma.checkIn.update({
      where: { id: mine.id },
      data: { ratedAt: new Date(), step: 'goal', goal: index ? 'Vor jedem Kauf über hundert Franken eine Nacht darüber schlafen und dann gemeinsam entscheiden, ob wir es brauchen' : null },
    })
  }
}
