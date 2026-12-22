import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearch } from '@tanstack/react-router'
import type { RowDto } from '@rappen/core'
import { useEffect, useState } from 'react'
import { monthsQuery, type RowSearch, rowsQuery, useCategories } from '../lib/queries.ts'
import { monthYear, t } from '../strings.ts'
import { Button, cx, Empty, ErrorNote, Field, Input, Loading, Placeholder, ScreenTitle, Select } from '../ui/basics.tsx'
import { RowDialog } from '../ui/row-dialog.tsx'
import { RowList } from '../ui/row-list.tsx'

export function RowsScreen() {
  const search = useSearch({ from: '/app/rows' })
  const navigate = useNavigate({ from: '/rows' })
  const { data: months } = useQuery(monthsQuery)
  const { list, name } = useCategories()
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...rowsQuery(search), placeholderData: keepPreviousData })
  const [open, setOpen] = useState<RowDto | null>(null)
  const [text, setText] = useState(search.q ?? '')
  const set = (patch: RowSearch) => void navigate({ search: (old) => ({ ...old, page: undefined, ...patch }), replace: true })

  // Search while typing, but not on every key.
  useEffect(() => {
    if (text === (search.q ?? '')) return
    const timer = setTimeout(() => set({ q: text || undefined }), 250)
    return () => clearTimeout(timer)
  })

  const category = search.category === 'none' ? t.rows.unsorted : search.category ? name(search.category) : null
  const total = (data?.rows ?? []).filter((r) => r.type === 'normal' || r.type === 'missing-card').reduce((n, r) => n + (search.category && search.category !== 'none' ? r.splits.filter((s) => s.categoryId === search.category).reduce((m, s) => m + s.amount, 0) : r.amount), 0)
  const page = search.page ?? 0
  return (
    <div className="max-w-4xl">
      <ScreenTitle>{category ? t.rows.titleIn(category, search.month) : search.month ? monthYear(search.month) : t.rows.title}</ScreenTitle>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div className="col-span-2 md:col-span-1">
          <Field label={t.rows.search}>{(id) => <Input id={id} type="search" placeholder={t.rows.searchHint} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        </div>
        <Field label={t.rows.month}>
          {(id) => (
            <Select id={id} value={search.month ?? ''} onChange={(e) => set({ month: e.target.value || undefined })}>
              <option value="">{t.rows.allMonths}</option>
              {[...(months?.months ?? [])].reverse().map(({ month }) => <option key={month} value={month}>{monthYear(month)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t.rows.category}>
          {(id) => (
            <Select id={id} value={search.category ?? ''} onChange={(e) => set({ category: e.target.value || undefined })}>
              <option value="">{t.rows.allCategories}</option>
              <option value="none">{t.rows.unsorted}</option>
              {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </Field>
      </div>
      <div className="mt-8">
        {error ? (
          <ErrorNote error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <Loading>{Array.from({ length: 8 }, (_, i) => <Placeholder key={i} className="mb-3 h-9" />)}</Loading>
        ) : data.rows.length === 0 ? (
          <Empty title={t.rows.empty.title} body={t.rows.empty.body}>
            <Button onClick={() => { setText(''); void navigate({ search: {}, replace: true }) }}>{t.rows.empty.action}</Button>
          </Empty>
        ) : (
          <div className={cx('transition-opacity', isPlaceholderData && 'opacity-60')}>
            <p aria-live="polite" className="mb-3 text-quiet">{t.rows.summary(data.rows.length, data.more, total)}</p>
            <RowList rows={data.rows} onOpen={setOpen} />
            <div className="mt-6 flex gap-3">
              {page > 0 && <Button onClick={() => set({ page: page - 1 || undefined })}>{t.rows.newer}</Button>}
              {data.more && <Button onClick={() => set({ page: page + 1 })}>{t.rows.more}</Button>}
            </div>
          </div>
        )}
      </div>
      <RowDialog row={open} onClose={() => setOpen(null)} />
    </div>
  )
}
