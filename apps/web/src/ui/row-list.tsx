import { useQuery } from '@tanstack/react-query'
import type { RowDto } from '@rappen/core'
import { meQuery, tagsQuery, useCategories } from '../lib/queries.ts'
import { day, dayYear, t } from '../strings.ts'
import type { ReactNode } from 'react'
import { cx, Money } from './basics.tsx'

/** Rows grouped by day, amounts on the right. In any other order every row says its own day. `without` is the tag of the page they are on. */
export function RowList({ rows, onOpen, byDay = true, without }: { rows: RowDto[]; onOpen: (row: RowDto) => void; byDay?: boolean; without?: string }) {
  const { name } = useCategories()
  const { data: tags } = useQuery(tagsQuery)
  const tagNames = (row: RowDto) => row.tags.flatMap((id) => (id === without ? [] : (tags?.find((tag) => tag.id === id)?.name ?? []))).join(', ')
  // Two days of different years must not look the same.
  const thisYear = useQuery(meQuery).data?.today.slice(0, 4)
  const say = rows.some((r) => r.date.slice(0, 4) !== (thisYear ?? rows[0]!.date.slice(0, 4))) ? dayYear : day
  const groups = byDay ? [...Map.groupBy(rows, (r) => r.date)].map(([date, own]) => ({ key: date, date, rows: own })) : rows.map((row) => ({ key: row.id, date: row.date, rows: [row] }))
  const describe = (row: RowDto) => (row.type !== 'normal' ? t.rows.type[row.type] : row.splits.length > 1 ? t.rows.split(row.splits.length) : name(row.splits[0]?.categoryId ?? null))
  return (
    <div>
      {groups.map(({ key, date, rows: own }) => (
        <Group key={key} name={byDay ? say(date) : null}>
          {byDay ? <h2 className="pt-3 text-small text-quiet md:py-3">{say(date)}</h2> : <p className="pt-3 text-small text-quiet md:py-3">{dayYear(date)}</p>}
          <ul>
            {own.map((row) => {
              const quiet = row.type === 'transfer' || row.type === 'card-bill'
              const unsorted = row.type === 'normal' && row.splits.some((s) => !s.categoryId)
              return (
                <li key={row.id} className="border-rule not-first:border-t">
                  <button type="button" onClick={() => onOpen(row)} className="group grid min-h-12 w-full grid-cols-[1fr_auto] items-baseline gap-x-4 py-2.5 text-left md:grid-cols-[1.7fr_1fr_8rem]">
                    <span className={cx('min-w-0 underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge', quiet ? 'text-quiet' : 'font-medium')}>{row.merchantName}</span>
                    <span className={cx('order-last col-span-2 min-w-0 text-small md:order-none md:col-span-1', unsorted || row.type === 'missing-card' ? 'text-ochre' : 'text-quiet')}>
                      {describe(row)}
                      {row.visibility !== 'SHARED' && <span className="text-ink">{` (${t.privacy.mark[row.visibility]})`}</span>}
                      {/* Last, so that who sees the row is not read as something about the tag. */}
                      {tagNames(row) && <span className="break-words">{` · ${tagNames(row)}`}</span>}
                    </span>
                    <span data-amount={row.amount} className={cx('text-right', quiet && 'text-quiet', row.amount > 0 && !quiet && 'text-green')}>
                      <Money amount={row.amount} exact />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Group>
      ))}
    </div>
  )
}

/** A day is a place to jump to for a screen reader, a single row is not. */
const Group = ({ name, children }: { name: string | null; children: ReactNode }) => {
  const look = 'border-t border-rule md:grid md:grid-cols-[7.500rem_1fr]'
  return name ? <section aria-label={name} className={look}>{children}</section> : <div className={look}>{children}</div>
}
