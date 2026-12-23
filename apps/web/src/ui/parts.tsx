import { Link, type LinkProps } from '@tanstack/react-router'
import type { RowsDto } from '@rappen/core'
import { useState } from 'react'
import { useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, cx, Money } from './basics.tsx'

const SHOWN = 6

/** What rows are made of: categories, or the subcategories of the one that is picked. A click goes one step deeper. */
export function Parts({ parts, category, linkTo }: { parts: RowsDto['parts']; category: string | undefined; linkTo: (categoryId: string | null) => LinkProps }) {
  const { byId } = useCategories()
  const [all, setAll] = useState(false)
  const largest = Math.max(1, ...parts.map((p) => Math.abs(p.total)))
  const line = 'grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 py-1.5 md:grid-cols-[13rem_1fr_8rem]'
  const bar = (total: number) => (
    <span aria-hidden className="order-last col-span-2 h-1.5 md:order-none md:col-span-1"><span className="block h-full bg-pencil" style={{ width: `${(Math.abs(total) / largest) * 100}%` }} /></span>
  )
  const money = (total: number) => <span className="text-right"><Money amount={total} exact /></span>
  return (
    <div className="mt-6 mb-12">
      <ul aria-label={category ? t.categories.parts : t.rows.where} className="border-t border-ink">
        {(all ? parts : parts.slice(0, SHOWN)).map(({ categoryId, total }) => (
          <li key={categoryId ?? 'none'} className="border-b border-rule">
            {categoryId !== null && categoryId === category ? (
              <p className={cx(line, 'text-quiet')}><span>{t.categories.rest}</span>{bar(total)}{money(total)}</p>
            ) : (
              <Link {...linkTo(categoryId)} className={cx(line, 'group')}>
                <span className="min-w-0 break-words underline decoration-edge underline-offset-4 group-hover:decoration-ink">{categoryId === null ? t.rows.unsorted : byId.get(categoryId)?.name}</span>
                {bar(total)}{money(total)}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {parts.length > SHOWN && <Button kind="quiet" className="mt-1" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t.overview.fewer : t.overview.more(parts.length - SHOWN)}</Button>}
    </div>
  )
}
