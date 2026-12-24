import { randomInt } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import {
  addDays, CHECK_IN_STEPS, type CheckInDto, type CheckInStep, lastCompleteMonth, lastDay, type Month, monthOf,
  pickPurchases, shiftMonth, type WorthAnswer,
} from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import type { Prisma } from '../generated/prisma/client.js'
import { AccountsService } from '../household/accounts.service.js'
import { HouseholdService, type HouseholdView } from '../household/household.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { toRowDto } from '../ledger/row.mapper.js'
import { ReviewService } from '../review/review.service.js'
import { SavingsService } from '../savings/savings.service.js'

const select = {
  id: true, userId: true, step: true, seed: true, purchaseIds: true, ratedAt: true, goal: true, finishedAt: true,
} satisfies Prisma.CheckInSelect
type Record = Prisma.CheckInGetPayload<{ select: typeof select }>

/** Quiet accounts have no booking on the very last day. */
const QUIET_DAYS = 4

@Injectable()
export class CheckInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
    private readonly reader: LedgerReader,
    private readonly review: ReviewService,
    private readonly savings: SavingsService,
    private readonly accounts: AccountsService,
  ) {}

  private async load(viewer: Viewer, month: Month) {
    const records = await this.prisma.checkIn.findMany({ where: { householdId: viewer.householdId, month }, select })
    return {
      mine: records.find((r) => r.userId === viewer.userId) ?? null,
      partner: records.find((r) => r.userId !== viewer.userId) ?? null,
    }
  }

  private async open(viewer: Viewer, month: Month): Promise<{ mine: Record; partner: Record | null; view: HouseholdView }> {
    const view = await this.household.view(viewer)
    if (month > lastCompleteMonth(view.today) || month < view.firstMonth) throw notFound()
    const { mine, partner } = await this.load(viewer, month)
    if (mine) return { mine, partner, view }
    const created = await this.prisma.checkIn.create({
      data: { householdId: viewer.householdId, userId: viewer.userId, month, seed: partner?.seed ?? randomInt(2 ** 31 - 1) },
      select,
    })
    return { mine: created, partner, view }
  }

  async get(viewer: Viewer, month: Month): Promise<CheckInDto> {
    const view = await this.household.view(viewer)
    if (month > lastCompleteMonth(view.today) || (view.hasData && month < view.firstMonth)) throw notFound()
    const { mine, partner } = await this.load(viewer, month)
    const [accounts, reviewCount, ratings, lastGoal] = await Promise.all([
      this.accounts.list(viewer),
      this.review.openCount(viewer),
      this.reader.sharedRatings(viewer),
      this.reader.goalOf(viewer, shiftMonth(month, -1)),
    ])
    // A purchase made private since then drops out for both.
    const rows = mine?.purchaseIds.length ? await this.reader.rows(viewer, { ids: mine.purchaseIds }) : []
    const purchases = (mine?.purchaseIds ?? []).flatMap((id) => {
      const row = rows.find((r) => r.id === id && r.visibility === 'SHARED' && r.kind === 'NORMAL')
      return row ? [toRowDto(row, viewer)] : []
    })
    const scoreOf = (userId: string | undefined, rowId: string) =>
      (ratings.find((r) => r.userId === userId && r.transactionId === rowId)?.score ?? null) as WorthAnswer | null
    const bothDone = Boolean(mine?.ratedAt && partner?.ratedAt)

    let results: CheckInDto['results'] = null
    let suggestions: CheckInDto['suggestions'] = []
    if (bothDone) {
      const [history, savings, verdicts] = await Promise.all([
        this.household.history(viewer, view, month, 12),
        this.savings.savings(viewer, view),
        this.household.verdicts(viewer),
      ])
      const kept = history.at(-1)?.kept ?? 0, usual = this.household.usualKept(view, history, month)
      suggestions = savings.suggestions
      const names = new Map(purchases.map((p) => [p.merchantId, p.merchantName]))
      results = {
        purchases: purchases.map((row) => ({ row, mine: scoreOf(viewer.userId, row.id), partner: scoreOf(partner!.userId, row.id) })),
        verdicts: [...names].flatMap(([id, name]) => {
          const verdict = id ? verdicts.merchants.get(id) : undefined
          return verdict ? [{ name, verdict }] : []
        }),
        kept,
        difference: usual === null ? null : kept - usual,
        measured: savings.measured,
      }
    }
    const goalOwner = mine?.goal ? mine : partner?.goal ? partner : null
    return {
      month,
      step: (mine?.step ?? 'import') as CheckInStep,
      accounts: accounts.map((a) => ({
        name: a.name,
        lastDate: a.lastDate,
        complete: a.lastDate !== null && a.lastDate >= addDays(lastDay(month), -QUIET_DAYS),
      })),
      reviewCount,
      purchases: purchases.map((row) => ({ row, score: scoreOf(viewer.userId, row.id) })),
      iAmDone: Boolean(mine?.ratedAt),
      partner: partner?.ratedAt ? 'rated' : partner ? 'started' : 'not-started',
      results,
      goal: bothDone && goalOwner ? { text: goalOwner.goal!, mine: goalOwner === mine } : null,
      lastGoal,
      suggestions,
    }
  }

  async goTo(viewer: Viewer, month: Month, step: CheckInStep): Promise<CheckInDto> {
    const { mine, partner, view } = await this.open(viewer, month)
    const needsBoth = CHECK_IN_STEPS.indexOf(step) > CHECK_IN_STEPS.indexOf('rate')
    if (needsBoth && !(mine.ratedAt && partner?.ratedAt)) throw new AppError('not-ready')
    const data: Prisma.CheckInUpdateInput = { step }
    if (step === 'rate' && mine.purchaseIds.length === 0) {
      // Both rate the same purchases, so whoever comes first decides the list.
      data.purchaseIds = partner?.purchaseIds.length ? partner.purchaseIds : this.pick(view, month, mine.seed)
    }
    if (step === 'done') data.finishedAt = new Date()
    await this.prisma.checkIn.update({ where: { id: mine.id }, data })
    return this.get(viewer, month)
  }

  private pick(view: HouseholdView, month: Month, seed: number): string[] {
    const flexible = new Set(view.categories.filter((c) => c.kind === 'FLEXIBLE').map((c) => c.id))
    return pickPurchases(
      view.rows
        .filter((r) => r.kind === 'NORMAL' && monthOf(r.date) === month && r.amount < 0 && flexible.has(r.splits[0]?.categoryId ?? ''))
        .map((r) => ({ id: r.id, date: r.date, amount: -r.amount, merchantId: r.merchantId })),
      seed,
    )
  }

  async rate(viewer: Viewer, month: Month, transactionId: string, score: WorthAnswer): Promise<void> {
    const { mine } = await this.load(viewer, month)
    if (!mine?.purchaseIds.includes(transactionId) || !(await this.reader.canSee(viewer, [transactionId]))) throw notFound()
    if (mine.ratedAt) throw new AppError('invalid')
    await this.prisma.rating.upsert({
      where: { userId_transactionId: { userId: viewer.userId, transactionId } },
      create: { userId: viewer.userId, transactionId, checkInId: mine.id, score },
      update: { score },
    })
  }

  async finishRating(viewer: Viewer, month: Month): Promise<CheckInDto> {
    const { mine } = await this.load(viewer, month)
    if (!mine) throw new AppError('not-ready')
    const current = await this.get(viewer, month)
    if (current.step !== 'rate' || current.purchases.some((p) => p.score === null)) throw new AppError('not-ready')
    if (!mine.ratedAt) await this.prisma.checkIn.update({ where: { id: mine.id }, data: { ratedAt: new Date() } })
    const after = await this.get(viewer, month)
    return after.results ? this.goTo(viewer, month, 'results') : after
  }

  /** One goal for both. Whoever writes last replaces the earlier one. */
  async setGoal(viewer: Viewer, month: Month, goal: string): Promise<CheckInDto> {
    const { mine, partner } = await this.load(viewer, month)
    if (!mine?.ratedAt || !partner?.ratedAt) throw new AppError('not-ready')
    await this.prisma.$transaction([
      this.prisma.checkIn.update({ where: { id: partner.id }, data: { goal: null } }),
      this.prisma.checkIn.update({ where: { id: mine.id }, data: { goal } }),
    ])
    return this.get(viewer, month)
  }
}
