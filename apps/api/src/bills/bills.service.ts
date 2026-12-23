import { Injectable } from '@nestjs/common'
import {
  type BillsDto, type ContractDto, contractState, INTERVALS, monthOf, monthsUpTo, reserveFor, type SeriesDto, shiftMonth, sum,
  upcoming, addMonths, type WorthAnswer,
} from '@rappen/core'
import { Clock } from '../common/clock.js'
import { notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView, type KnownSeries } from '../household/household.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'

export interface ContractInput {
  name: string
  endDate: string
  noticeValue: number
  noticeUnit: 'days' | 'months'
  seriesKey: string | null
}

const subscriptionsOf = (view: HouseholdView) => view.categories.find((c) => c.key === 'subscriptions')?.id

@Injectable()
export class BillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
    private readonly reader: LedgerReader,
    private readonly clock: Clock,
  ) {}

  private async load(viewer: Viewer, loaded?: HouseholdView) {
    const view = loaded ?? (await this.household.view(viewer))
    return { view, series: await this.household.series(viewer, view) }
  }

  async bills(viewer: Viewer, loaded?: HouseholdView): Promise<BillsDto> {
    const { view, series } = await this.load(viewer, loaded)
    const worth = await this.worth(viewer, view, series)
    const active = series.filter((s) => s.status !== 'DISMISSED')
    // The twelve months that start now.
    const months = monthsUpTo(shiftMonth(monthOf(view.today), 11), 12)
    const irregular = active.filter((s) => s.status === 'CONFIRMED' && s.interval !== 'monthly' && !s.possiblyEnded)
    const due = irregular.flatMap((s) => upcoming(s, months).map((u) => ({ ...u, name: s.merchantName, interval: s.interval })))
    const timeline = months.map((month) => {
      const bills = due.filter((d) => d.month === month).map(({ name, date, amount, interval }) => ({ name, date, amount, interval }))
      return { month, bills, total: sum(bills.map((b) => b.amount)) }
    })
    return {
      series: active.map(({ payments, status, decisionId: _, ...s }): SeriesDto => ({
        ...s,
        confirmed: status === 'CONFIRMED',
        paymentCount: payments.length,
        latestPaymentId: payments.at(-1)!.id,
        worth: worth.get(s.key) ?? null,
      })),
      reserve: reserveFor(timeline.map((t) => t.total)),
      timeline,
      contracts: await this.contracts(viewer, view, series),
    }
  }

  /** "Still worth it?" for subscriptions. Hidden from each other until both have answered. */
  private async worth(viewer: Viewer, view: HouseholdView, series: KnownSeries[]) {
    const ratings = (await this.reader.sharedRatings(viewer)).filter((r) => r.checkIn === null)
    const subscriptions = subscriptionsOf(view)
    const result = new Map<string, NonNullable<SeriesDto['worth']>>()
    for (const s of series) {
      if (s.categoryId !== subscriptions) continue
      const answers = ratings.filter((r) => r.transaction.merchantId === s.merchantId)
      const mine = (answers.filter((r) => r.userId === viewer.userId).at(-1)?.score ?? null) as WorthAnswer | null
      const partner = (answers.filter((r) => r.userId !== viewer.userId).at(-1)?.score ?? null) as WorthAnswer | null
      result.set(s.key, { mine, partner: mine === null ? null : partner, partnerAnswered: partner !== null })
    }
    return result
  }

  async answerWorth(viewer: Viewer, key: string, score: WorthAnswer): Promise<void> {
    const { view, series } = await this.load(viewer)
    const found = series.find((s) => s.key === key && s.categoryId === subscriptionsOf(view))
    if (!found) throw notFound()
    const ids = found.payments.map((p) => p.id)
    const transactionId = ids.at(-1)!
    await this.prisma.$transaction([
      this.prisma.rating.deleteMany({ where: { userId: viewer.userId, checkInId: null, transactionId: { in: ids } } }),
      this.prisma.rating.upsert({
        where: { userId_transactionId: { userId: viewer.userId, transactionId } },
        create: { userId: viewer.userId, transactionId, score },
        update: { score },
      }),
    ])
  }

  async decide(viewer: Viewer, key: string, status: 'CONFIRMED' | 'DISMISSED' | null): Promise<string | null> {
    const { series } = await this.load(viewer)
    const found = series.find((s) => s.key === key)
    if (!found) throw notFound()
    if (status === null) {
      if (found.decisionId) await this.prisma.recurringSeries.delete({ where: { id: found.decisionId } })
      return null
    }
    const data = { status, typicalAmount: found.typicalAmount, decidedAt: new Date() }
    if (found.decisionId) {
      await this.prisma.recurringSeries.update({ where: { id: found.decisionId }, data })
      return found.decisionId
    }
    const created = await this.prisma.recurringSeries.create({
      data: { householdId: viewer.householdId, merchantId: found.merchantId, interval: found.interval, ...data },
      select: { id: true },
    })
    return created.id
  }

  private async contracts(viewer: Viewer, view: HouseholdView, series: KnownSeries[]): Promise<ContractDto[]> {
    const accountOf = new Map(view.rows.map((r) => [r.id, r.accountId]))
    // Rows come sorted by date, so the last one of an account wins.
    const dataThrough = new Map(view.rows.map((r) => [r.accountId, r.date]))
    const contracts = await this.prisma.contract.findMany({
      where: { householdId: viewer.householdId },
      select: { id: true, name: true, endDate: true, noticeValue: true, noticeUnit: true, cancelledOn: true, seriesId: true },
    })
    return contracts
      .map((c): ContractDto => {
        const s = c.seriesId ? series.find((x) => x.decisionId === c.seriesId) : undefined
        const noticeUnit = c.noticeUnit === 'days' ? 'days' : 'months'
        const payments = s && {
          dates: s.payments.map((p) => p.date),
          dataThrough: dataThrough.get(accountOf.get(s.payments.at(-1)!.id) ?? '') ?? s.lastDate,
          nextDate: (after: string) => {
            const step = INTERVALS[s.interval].months
            let next = s.nextDate
            for (let i = 1; next <= after; i++) next = addMonths(s.nextDate, i * step)
            return next
          },
        }
        return {
          id: c.id,
          name: c.name,
          endDate: c.endDate,
          noticeValue: c.noticeValue,
          noticeUnit,
          cancelledOn: c.cancelledOn,
          seriesKey: s?.key ?? null,
          yearlyCost: s?.yearlyCost ?? null,
          state: contractState({ endDate: c.endDate, noticeValue: c.noticeValue, noticeUnit, cancelledOn: c.cancelledOn }, view.today, payments ?? null),
        }
      })
      .sort((a, b) => Number(a.state.state === 'ended') - Number(b.state.state === 'ended') || a.endDate.localeCompare(b.endDate))
  }

  private async seriesIdFor(viewer: Viewer, key: string | null) {
    // Attaching a contract to a bill says the bill is real, so it is confirmed at the same time.
    return key === null ? null : this.decide(viewer, key, 'CONFIRMED')
  }

  async addContract(viewer: Viewer, { seriesKey, ...input }: ContractInput) {
    const seriesId = await this.seriesIdFor(viewer, seriesKey)
    await this.prisma.contract.create({ data: { householdId: viewer.householdId, seriesId, ...input } })
  }
  async changeContract(viewer: Viewer, id: string, { seriesKey, ...input }: ContractInput) {
    const seriesId = await this.seriesIdFor(viewer, seriesKey)
    await this.prisma.contract.update({ where: { id }, data: { seriesId, ...input } })
  }
  async setCancelled(id: string, cancelled: boolean) {
    await this.prisma.contract.update({ where: { id }, data: { cancelledOn: cancelled ? this.clock.today() : null } })
  }
  async deleteContract(id: string) {
    await this.prisma.contract.delete({ where: { id } })
  }
}
