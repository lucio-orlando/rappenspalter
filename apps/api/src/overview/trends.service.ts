import { Injectable } from '@nestjs/common'
import { categoryTrend, categoryTrends, isSpending, type Month, monthsUpTo, type TrendDto, type TrendsDto } from '@rappen/core'
import { notFound } from '../common/errors.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService, type HouseholdView, monthsWithData } from '../household/household.service.js'
import { LedgerReader } from '../ledger/ledger.reader.js'

/** Finished months next to each other. Shared rows, and private totals only as far as Month shows them. */
@Injectable()
export class TrendsService {
  constructor(
    private readonly household: HouseholdService,
    private readonly reader: LedgerReader,
  ) {}

  async all(viewer: Viewer, count: number): Promise<TrendsDto> {
    const view = await this.household.view(viewer)
    const { known, shown, last } = period(view, count)
    if (!known.size) return { months: [], missing: [], categories: [], available: 0 }
    return {
      months: await this.household.history(viewer, view, last, count),
      missing: shown.filter((m) => !known.has(m)),
      categories: categoryTrends(view.rows, view.categories, shown, known, last),
      available: known.size,
    }
  }

  async one(viewer: Viewer, id: string, count: number): Promise<TrendDto> {
    // The view knows main categories only, and here it is about what is below them.
    const [view, rows, categories] = await Promise.all([this.household.view(viewer), this.reader.sharedRows(viewer), this.household.categories(viewer)])
    const category = categories.find((c) => c.id === id)
    if (!category || !isSpending(category)) throw notFound()
    const { known, shown, last } = period(view, count)
    return categoryTrend(rows, categories, id, shown, known, last)
  }
}

function period(view: HouseholdView, count: number): { known: Set<Month>; shown: Month[]; last: Month } {
  const last = view.lastCompleteMonth
  const known = new Set(monthsWithData(view).filter((m) => m <= last))
  return { known, last, shown: known.size ? monthsUpTo(last, count).filter((m) => m >= view.firstMonth) : [] }
}
