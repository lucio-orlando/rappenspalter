import { Injectable } from '@nestjs/common'
import { counts, isSpending, lastDay, monthOf, RUN_MONTHS, sum, type YearDto, yearChanges } from '@rappen/core'
import { notFound } from '../common/errors.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView, monthsWithData, yearsWithData } from '../household/household.service.js'
import { SavingsService } from '../savings/savings.service.js'
import { TagsService } from '../tags/tags.service.js'

const WORTH_SHOWN = 6

/** A year as the two of you had it. Shared rows, and private totals only as far as Month shows them. */
@Injectable()
export class YearService {
  constructor(
    private readonly household: HouseholdService,
    private readonly savings: SavingsService,
    private readonly tags: TagsService,
  ) {}

  async year(viewer: Viewer, year: string): Promise<YearDto> {
    const view = await this.household.view(viewer)
    const years = yearsWithData(view)
    if (!years.includes(year)) throw notFound()
    // Finished months with rows of their own. These are the ones Month has a page for.
    const own = monthsWithData(view).filter((m) => m.startsWith(year) && m <= view.lastCompleteMonth)
    const [history, verdicts, tags, { experiments }] = await Promise.all([
      this.household.history(viewer, view, own.at(-1)!, 12),
      this.household.verdicts(viewer, year),
      this.tags.shared(viewer, `${own[0]}-01`, lastDay(own.at(-1)!)),
      this.savings.savings(viewer, view),
    ])
    const months = history.filter((m) => own.includes(m.month))
    const finished = experiments.filter((e) => e.result.monthsDone === RUN_MONTHS && e.result.points.findLast((p) => p.phase === 'run')?.month.startsWith(year))
    const total = (of: (m: (typeof months)[number]) => number) => sum(months.map(of))
    return {
      year,
      complete: months.length === 12,
      running: view.today.startsWith(year),
      months,
      totals: {
        income: total((m) => m.income),
        spending: total((m) => m.fixed + m.flexible + m.unsorted + m.private),
        kept: total((m) => m.kept),
        invested: total((m) => m.invested),
      },
      changes: yearChanges(view.rows, view.categories, year, view.firstMonth, view.lastCompleteMonth),
      worth: worthIt(view, new Set(own), verdicts.merchants),
      proven: sum(finished.filter((e) => e.result.outcome === 'proven').map((e) => e.result.net)),
      sortFirst: finished.some((e) => e.result.outcome === 'sort-first'),
      tags,
      years,
    }
  }
}

/** The shops with a verdict, and what was spent there in these months. */
function worthIt(view: HouseholdView, months: ReadonlySet<string>, verdicts: ReadonlyMap<string, YearDto['worth'][number]['verdict']>): YearDto['worth'] {
  const spending = new Set(view.categories.filter(isSpending).map((c) => c.id))
  const shops = new Map<string, YearDto['worth'][number]>()
  for (const row of view.rows) {
    const verdict = row.merchantId ? verdicts.get(row.merchantId) : undefined
    if (!verdict || !counts(row) || !months.has(monthOf(row.date))) continue
    const amount = -sum(row.splits.filter((s) => (s.categoryId ? spending.has(s.categoryId) : s.amount < 0)).map((s) => s.amount))
    const shop = shops.get(row.merchantId!) ?? { merchantName: row.merchantName, verdict, spent: 0 }
    shops.set(row.merchantId!, { ...shop, spent: shop.spent + amount })
  }
  return [...shops.values()]
    .filter((s) => s.spent > 0)
    .sort((a, b) => b.spent - a.spent || a.merchantName.localeCompare(b.merchantName))
    .slice(0, WORTH_SHOWN)
}
