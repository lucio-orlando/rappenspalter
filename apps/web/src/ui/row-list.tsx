import type { RowDto } from '@rappen/core'
import { useCategories } from '../lib/queries.ts'
import { day, t } from '../strings.ts'
import { cx, Money } from './basics.tsx'

/** Rows grouped by day, amounts on the right. */
export function RowList({ rows, onOpen }: { rows: RowDto[]; onOpen: (row: RowDto) => void }) {
  const { name } = useCategories()
  const days = [...new Set(rows.map((r) => r.date))]
  const describe = (row: RowDto) => (row.type !== 'normal' ? t.rows.type[row.type] : row.splits.length > 1 ? t.rows.split(row.splits.length) : name(row.splits[0]?.categoryId ?? null))
  return (
    <div>
      {days.map((date) => (
        <section key={date} aria-label={day(date)} className="border-t border-rule md:grid md:grid-cols-[7.500rem_1fr]">
          <h2 className="pt-3 text-small text-quiet md:py-3">{day(date)}</h2>
          <ul>
            {rows.filter((r) => r.date === date).map((row) => {
              const quiet = row.type === 'transfer' || row.type === 'card-bill'
              const unsorted = row.type === 'normal' && row.splits.some((s) => !s.categoryId)
              return (
                <li key={row.id} className="border-rule not-first:border-t">
                  <button type="button" aria-label={t.rows.open(row.merchantName, row.amount, row.date)} onClick={() => onOpen(row)} className="group grid min-h-12 w-full grid-cols-[1fr_auto] items-baseline gap-x-4 py-2.5 text-left md:grid-cols-[1fr_1fr_8rem]">
                    <span className={cx('truncate underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge', quiet ? 'text-quiet' : 'font-medium')}>{row.merchantName}</span>
                    <span className={cx('order-last col-span-2 truncate text-small md:order-none md:col-span-1', unsorted || row.type === 'missing-card' ? 'text-ochre' : 'text-quiet')}>
                      {describe(row)}
                      {row.visibility !== 'SHARED' && <span className="text-ink">{` (${t.privacy.mark[row.visibility]})`}</span>}
                    </span>
                    <span className={cx('text-right', quiet && 'text-quiet', row.amount > 0 && !quiet && 'text-green')}>
                      <Money amount={row.amount} exact />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
