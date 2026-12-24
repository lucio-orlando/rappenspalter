import { type MonthTotals, spentIn } from '@rappen/core'
import { chf, monthYear, t } from '../strings.ts'
import { type Fact, SquareChart, type SquareColumn } from './square-chart.tsx'

/** What came in against what went out. The gap between the line and the column is what was left. */
export function FlowChart({ months, missing = [] }: { months: MonthTotals[]; missing?: string[] }) {
  const f = t.trends
  const o = t.overview
  // Only what there is in one of the months, and then in all of them, so that nothing jumps.
  const has = (of: (m: MonthTotals) => number) => months.some((m) => of(m) > 0)
  const [hasUnsorted, hasPrivate] = [has((m) => m.unsorted), has((m) => m.private)]
  const columns: SquareColumn[] = months.map((m) => {
    const facts: Fact[] = [
      { label: f.in, amount: m.income, tone: 'line' }, { label: o.fixed, amount: m.fixed, tone: 'fixed' },
      ...(hasPrivate ? [{ label: o.private, amount: m.private, tone: 'before' as const }] : []), { label: o.flexible, amount: m.flexible, tone: 'now' }, ...(hasUnsorted ? [{ label: o.unsorted, amount: m.unsorted, tone: 'mark' as const }] : []),
      { label: f.kept, amount: m.kept },
    ]
    // Grey never lies next to ochre: the two are hard to tell apart.
    const parts = [{ value: m.fixed, tone: 'fixed' as const }, { value: m.private, tone: 'before' as const }, { value: m.flexible, tone: 'now' as const }, { value: m.unsorted, tone: 'mark' as const }]
      // More came back than was spent: that lowers the rest instead of being drawn below zero.
      .map((p) => ({ ...p, value: Math.max(0, p.value) }))
    return { month: m.month, missing: missing.includes(m.month), line: m.income, bars: [{ value: parts.reduce((sum, p) => sum + p.value, 0), tone: 'now', parts }], facts }
  })
  return (
    <SquareChart columns={columns} label={f.flow} onward={(month) => ({ link: { to: '/month/$month', params: { month } }, name: f.see(month) })} text={months.map((m) => `${monthYear(m.month)}: ${missing.includes(m.month) ? f.missing : `${f.in} ${chf(m.income)}, ${f.out} ${chf(spentIn(m))}`}`).join('. ')} />
  )
}
