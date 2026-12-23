import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import type { RowDto, RowsDto } from '@rappen/core'
import { useEffect, useState } from 'react'
import { exportUrl, monthsQuery, type RowSearch, rowsQuery, useCategories } from '../lib/queries.ts'
import { monthYear, periodName, t } from '../strings.ts'
import { Button, cx, Empty, ErrorNote, Field, Input, Loading, Money, Placeholder, ScreenTitle, Select } from '../ui/basics.tsx'
import { RowDialog } from '../ui/row-dialog.tsx'
import { RowList } from '../ui/row-list.tsx'

/** As many as the api sends at once. */
const PAGE = 100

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
  const years = [...new Set((months?.months ?? []).map(({ month }) => month.slice(0, 4)))].reverse()
  const page = search.page ?? 0
  return (
    <div className="max-w-4xl">
      <ScreenTitle>{category ? t.rows.titleIn(category, search.month) : search.month ? periodName(search.month) : t.rows.title}</ScreenTitle>
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div className="col-span-2 md:col-span-1">
          <Field label={t.rows.search}>{(id) => <Input id={id} type="search" placeholder={t.rows.searchHint} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        </div>
        <Field label={t.rows.month}>
          {(id) => (
            <Select id={id} value={search.month ?? ''} onChange={(e) => set({ month: e.target.value || undefined })}>
              <option value="">{t.rows.allMonths}</option>
              {years.map((year) => <option key={year} value={year}>{t.rows.wholeYear(year)}</option>)}
              {[...(months?.months ?? [])].reverse().map(({ month }) => <option key={month} value={month}>{monthYear(month)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t.rows.category}>
          {(id) => (
            <Select id={id} value={search.category ?? ''} onChange={(e) => set({ category: e.target.value || undefined })}>
              <option value="">{t.rows.allCategories}</option>
              <option value="none">{t.rows.unsorted}</option>
              {list.map((c) => <option key={c.id} value={c.id}>{name(c.id)}</option>)}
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
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6">
              <p aria-live="polite" className="text-quiet">{t.rows.summary(data.count, data.total)}{data.count > data.rows.length && <span className="block text-small">{t.rows.page(page * PAGE + 1, page * PAGE + data.rows.length)}</span>}</p>
              <Button asChild kind="quiet"><a href={exportUrl(search)} download title={t.rows.saveHint}>{t.rows.save}</a></Button>
            </div>
            {data.parts.length > 0 && <Parts parts={data.parts} search={search} />}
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

/** What an open category is made of. */
function Parts({ parts, search }: { parts: RowsDto['parts']; search: RowSearch }) {
  const { byId } = useCategories()
  const line = 'flex min-h-11 items-center justify-between gap-4'
  return (
    <ul aria-label={t.categories.parts} className="mb-10 max-w-md border-t border-ink">
      {parts.map(({ categoryId, total }) => (
        <li key={categoryId} className="border-b border-rule">
          {categoryId === search.category ? (
            <p className={cx(line, 'text-quiet')}><span>{t.categories.rest}</span><Money amount={total} exact /></p>
          ) : (
            <Link to="/rows" search={{ ...search, category: categoryId, page: undefined }} className={cx(line, 'group')}>
              <span className="min-w-0 break-words underline decoration-edge underline-offset-4 group-hover:decoration-ink">{byId.get(categoryId)?.name}</span>
              <Money amount={total} exact />
            </Link>
          )}
        </li>
      ))}
    </ul>
  )
}
