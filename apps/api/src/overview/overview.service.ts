import { Injectable } from '@nestjs/common'
import {
  daysBetween, findDoubleCharges, isSpending, lastCompleteMonth, type Month, monthOf, monthsBefore, type NextAction, type OverviewDto, shiftMonth,
  spendByCategory, tightLimits, usualOf, whatChanged,
} from '@rappen/core'
import { BillsService } from '../bills/bills.service.js'
import { notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView, monthsWithData } from '../household/household.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { ReviewService } from '../review/review.service.js'
import { SavingsService } from '../savings/savings.service.js'

@Injectable()
export class OverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly household: HouseholdService,
    private readonly reader: LedgerReader,
    private readonly review: ReviewService,
    private readonly bills: BillsService,
    private readonly savings: SavingsService,
  ) {}

  async overview(viewer: Viewer, month: Month): Promise<OverviewDto> {
    const view = await this.household.view(viewer)
    // A month with nothing but a card bill is there for whoever can see that one. Private rows make no month.
    if (!monthsWithData(view).includes(month) && !(await this.reader.rows(viewer, { period: month })).some((r) => r.visibility === 'SHARED')) throw notFound()
    const [history, privates, action, series, goal] = await Promise.all([
      this.household.history(viewer, view, month, 12),
      this.reader.privateTotals(viewer),
      this.nextAction(viewer, view),
      this.household.series(viewer, view),
      this.reader.goalOf(viewer, shiftMonth(month, -1)),
    ])
    const spend = spendByCategory(view.rows)
    const before = monthsBefore(view.rows, month)
    const closed = privates.closed.has(month)
    // Buying the same share twice is a decision, not a mistake of the shop.
    const invested = new Set(view.categories.filter((c) => c.kind === 'INVESTED').map((c) => c.id))
    return {
      month,
      closed,
      inProgress: month > view.lastCompleteMonth,
      totals: history.at(-1)!,
      usual: this.household.usualKept(view, history, month),
      history,
      changes: whatChanged(view.rows, view.categories, month, series),
      breakdown: view.categories
        .filter(isSpending)
        .map((c) => ({
          categoryId: c.id,
          amount: spend.get(c.id)?.get(month) ?? 0,
          usual: usualOf(before.map((m) => spend.get(c.id)?.get(m) ?? 0)),
        }))
        .filter((b) => b.amount !== 0)
        .sort((a, b) => b.amount - a.amount),
      action,
      limits: tightLimits(
        view.categories.flatMap((c) => (c.limit && !c.hidden ? [{ categoryId: c.id, limit: c.limit }] : [])),
        new Map(view.categories.map((c) => [c.id, spend.get(c.id)?.get(month) ?? 0])),
        month,
        view.today,
      ),
      doubles: findDoubleCharges(view.rows.filter((r) => !r.splits.some((s) => invested.has(s.categoryId ?? ''))))
        // A refund that was asked for is followed until it arrives, also in the months after.
        .filter(({ second }) => monthOf(second.date) === month || (second.doubleAnswer === 'CLAIMED' && monthOf(second.date) < month))
        .map(({ first, second }) => ({
          id: second.id,
          firstId: first.id,
          merchantName: second.merchantName,
          amount: -second.amount,
          firstDate: first.date,
          date: second.date,
          claimed: second.doubleAnswer === 'CLAIMED',
        })),
      goal,
      private: { mine: privates.mine.get(month) ?? 0, partner: closed ? (privates.partner.get(month) ?? 0) : null },
    }
  }

  /** One thing to do next, the most useful one. */
  private async nextAction(viewer: Viewer, view: HouseholdView): Promise<NextAction> {
    const month = lastCompleteMonth(view.today)
    if (view.lastCompleteMonth < month) return { type: 'import', month }

    const checkIns = await this.prisma.checkIn.findMany({
      where: { householdId: viewer.householdId, month },
      select: { userId: true, ratedAt: true, finishedAt: true },
    })
    const mine = checkIns.find((c) => c.userId === viewer.userId)
    const partnerDone = checkIns.some((c) => c.userId !== viewer.userId && c.ratedAt)
    if (!mine?.finishedAt && (!mine?.ratedAt || partnerDone)) return { type: 'check-in', month, started: Boolean(mine), partnerDone }

    const count = await this.review.openCount(viewer)
    if (count > 0) return { type: 'review', count }
    const { contracts } = await this.bills.bills(viewer, view)
    const urgent = contracts.find((c) => c.state.state === 'open' && daysBetween(view.today, c.state.cancelBy) <= 30)
    if (urgent?.state.state === 'open') return { type: 'contract', name: urgent.name, cancelBy: urgent.state.cancelBy }
    if (mine?.ratedAt && !partnerDone) return { type: 'waiting', month }
    const [idea] = await this.savings.ideas(viewer, view)
    if (idea) return { type: 'suggestion', yearly: idea.yearly, rise: idea.type === 'category-up' ? { category: idea.categoryName, above: idea.actual - idea.usual, month: idea.month } : null }
    return { type: 'none' }
  }
}
