import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { isSpending, type RowDto, type RowsDto } from '@rappen/core'
import { useEffect, useRef, useState } from 'react'
import { accountsQuery, exportUrl, meQuery, monthsQuery, type RowSearch, rowsQuery, useCategories } from '../lib/queries.ts'
import { chf, dayYear, monthYear, periodName, t } from '../strings.ts'
import { Button, Choice, cx, Empty, ErrorNote, Field, Input, Loading, Money, Placeholder, ScreenTitle, Select } from '../ui/basics.tsx'
import { CategoryField } from '../ui/category-picker.tsx'
import { MoneyInput } from '../ui/money-input.tsx'
import { RowDialog } from '../ui/row-dialog.tsx'
import { RowList } from '../ui/row-list.tsx'

/** As many as the api sends at once. */
const PAGE = 100
const r = t.rows
type Set = (patch: RowSearch) => void

export function RowsScreen() {
  const search = useSearch({ from: '/app/rows' })
  const navigate = useNavigate({ from: '/rows' })
  const { name, byId } = useCategories()
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...rowsQuery(search), placeholderData: keepPreviousData })
  const [open, setOpen] = useState<RowDto | null>(null)
  const set: Set = (patch) => void navigate({ search: (old) => ({ ...old, page: undefined, ...patch }), replace: true })
  const clear = () => void navigate({ search: { type: search.type }, replace: true })

  const category = search.category === 'none' ? r.unsorted : search.category ? name(search.category) : null
  const what = category ?? (search.type ? r.types[search.type] : null)
  const page = search.page ?? 0
  return (
    <div className="max-w-4xl">
      <ScreenTitle>{what ? r.titleIn(what, search.month) : search.month ? periodName(search.month) : r.title}</ScreenTitle>
      <div className="mt-5">
        <Choice label={r.show} hideLabel value={search.type ?? 'all'} options={[['spending', r.types.spending], ['income', r.types.income], ['all', r.types.all]]} onChange={(type) => set({ type: type === 'all' ? undefined : type })} />
      </div>
      <Filters search={search} set={set} onClear={clear} pickCategory={(id) => {
        const picked = byId.get(id)
        // "Income" within spending would always be empty.
        const fits = !picked || !search.type || (search.type === 'income' ? picked.kind === 'INCOME' : isSpending(picked))
        set({ category: id || undefined, ...(fits ? {} : { type: undefined }) })
      }} />
      <div className="mt-8">
        {error ? (
          <ErrorNote error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <Loading>{Array.from({ length: 8 }, (_, i) => <Placeholder key={i} className="mb-3 h-9" />)}</Loading>
        ) : data.rows.length === 0 ? (
          <Empty title={r.empty.title} body={r.empty.body}>
            <Button onClick={clear}>{r.empty.action}</Button>
          </Empty>
        ) : (
          <div className={cx('transition-opacity', isPlaceholderData && 'opacity-60')}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6">
              <p aria-live="polite" className="text-lead font-semibold">{r.summary(data.count, data.total, search.type !== undefined)}{data.count > data.rows.length && <span className="block text-small font-normal text-quiet">{r.page(page * PAGE + 1, page * PAGE + data.rows.length)}</span>}</p>
              <Button asChild kind="quiet"><a href={exportUrl(search)} download title={r.saveHint}>{r.save}</a></Button>
            </div>
            {data.parts.length > 0 && <Parts parts={data.parts} search={search} />}
            <RowList rows={data.rows} onOpen={setOpen} byDay={!search.sort} />
            <div className="mt-6 flex gap-3">
              {page > 0 && <Button onClick={() => set({ page: page - 1 || undefined })}>{r.newer}</Button>}
              {data.more && <Button onClick={() => set({ page: page + 1 })}>{r.more}</Button>}
            </div>
          </div>
        )}
      </div>
      <RowDialog row={open} onClose={() => setOpen(null)} />
    </div>
  )
}

/**
 * What is in a field while somebody types. It is passed on after a short pause. When the filter changes
 * elsewhere, by a removed chip or "Clear all", the field follows, and `resets` counts how often.
 */
function useTyped<T>(current: T, pass: (value: T) => void) {
  const [state, setState] = useState({ value: current, passed: current, seen: current, resets: 0 })
  if (current !== state.seen) setState(current === state.passed ? { ...state, seen: current } : { value: current, passed: current, seen: current, resets: state.resets + 1 })
  const latest = useRef(pass)
  useEffect(() => {
    latest.current = pass
  })
  const { value, passed, resets } = state
  useEffect(() => {
    if (value === passed) return
    const timer = setTimeout(() => {
      setState((old) => ({ ...old, passed: value }))
      latest.current(value)
    }, 300)
    return () => clearTimeout(timer)
  }, [value, passed])
  return { value, resets, type: (next: T) => setState((old) => ({ ...old, value: next })) }
}

function Filters({ search, set, onClear, pickCategory }: { search: RowSearch; set: Set; onClear: () => void; pickCategory: (id: string) => void }) {
  const { data: months } = useQuery(monthsQuery)
  const { data: accounts } = useQuery(accountsQuery)
  const { data: me } = useQuery(meQuery)
  const [more, setMore] = useState(false)
  const text = useTyped(search.q ?? '', (q) => set({ q: q || undefined }))
  const years = [...new Set((months?.months ?? []).map(({ month }) => month.slice(0, 4)))].reverse()
  const account = search.account === 'partner' ? r.sharedBy(me?.partnerName ?? '') : (accounts?.find((x) => x.id === search.account)?.name ?? r.account)
  const further: [keyof RowSearch, string | false | undefined][] = [
    ['from', search.from && r.chips.from(dayYear(search.from))], ['to', search.to && r.chips.to(dayYear(search.to))], ['account', search.account && account],
    ['min', search.min !== undefined && r.chips.min(chf(search.min))], ['max', search.max !== undefined && r.chips.max(chf(search.max))], ['sort', search.sort && r.largest.toLowerCase()],
  ]
  const active = further.filter(([, label]) => label)
  const isFiltered = active.length > 0 || Boolean(search.q || search.month || search.category || search.merchant)
  return (
    <search aria-label={r.filters} className="mt-5 block">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-[1.4fr_1fr_1.2fr]">
        <div className="col-span-2 md:col-span-1">
          <Field label={r.search}>{(id) => <Input id={id} type="search" placeholder={r.searchHint} value={text.value} onChange={(e) => text.type(e.target.value)} />}</Field>
        </div>
        <Field label={r.month}>
          {(id) => (
            <Select id={id} value={search.month ?? ''} onChange={(e) => set({ month: e.target.value || undefined, from: undefined, to: undefined })}>
              <option value="">{r.allMonths}</option>
              {years.map((year) => <option key={year} value={year}>{r.wholeYear(year)}</option>)}
              {[...(months?.months ?? [])].reverse().map(({ month }) => <option key={month} value={month}>{monthYear(month)}</option>)}
            </Select>
          )}
        </Field>
        <Field label={r.category}>{(id) => <CategoryField id={id} label={r.category} purpose="filter" value={search.category ?? ''} onPick={pickCategory} />}</Field>
      </div>
      {more && (
        <div className="mt-4 grid animate-enter grid-cols-2 gap-4 md:grid-cols-4">
          <Field label={r.from}>{(id) => <Input id={id} type="date" value={search.from ?? ''} max={search.to} onChange={(e) => set({ from: e.target.value || undefined, month: undefined })} />}</Field>
          <Field label={r.to}>{(id) => <Input id={id} type="date" value={search.to ?? ''} min={search.from} onChange={(e) => set({ to: e.target.value || undefined, month: undefined })} />}</Field>
          <Size label={r.min} value={search.min} onValue={(min) => set({ min })} />
          <Size label={r.max} value={search.max} onValue={(max) => set({ max })} />
          <div className="col-span-2">
            <Field label={r.account}>
              {(id) => (
                <Select id={id} value={search.account ?? ''} onChange={(e) => set({ account: e.target.value || undefined })}>
                  <option value="">{r.allAccounts}</option>
                  {accounts?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  <option value="partner">{r.sharedBy(me?.partnerName ?? '')}</option>
                </Select>
              )}
            </Field>
          </div>
          <div className="col-span-2">
            <Field label={r.order}>
              {(id) => (
                <Select id={id} value={search.sort ?? ''} onChange={(e) => set({ sort: e.target.value === 'amount' ? 'amount' : undefined })}>
                  <option value="">{r.newest}</option>
                  <option value="amount">{r.largest}</option>
                </Select>
              )}
            </Field>
          </div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <Button kind="quiet" aria-expanded={more} onClick={() => setMore(!more)}>{more ? r.fewerFilters : r.moreFilters}</Button>
        {!more && active.map(([key, label]) => (
          <Button key={key} className="!px-3 text-small" aria-label={r.remove(label as string)} onClick={() => set({ [key]: undefined })}>
            {label}
            <svg aria-hidden viewBox="0 0 16 16" className="size-3 stroke-current stroke-2"><path d="m2 2 12 12M14 2 2 14" /></svg>
          </Button>
        ))}
        {isFiltered && <Button kind="quiet" onClick={onClear}>{r.clear}</Button>}
      </div>
    </search>
  )
}

function Size({ label, value, onValue }: { label: string; value: number | undefined; onValue: (value: number | undefined) => void }) {
  const typed = useTyped(value, onValue)
  return <Field label={label}>{(id) => <MoneyInput key={typed.resets} id={id} amount={value ?? null} onAmount={(next) => typed.type(next !== null && next >= 0 && next <= 2_000_000_000 ? next : undefined)} />}</Field>
}

const SHOWN = 6

/** What the rows are made of: categories, or the subcategories of one. A click goes one step deeper. */
function Parts({ parts, search }: { parts: RowsDto['parts']; search: RowSearch }) {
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
      <ul aria-label={search.category ? t.categories.parts : r.where} className="border-t border-ink">
        {(all ? parts : parts.slice(0, SHOWN)).map(({ categoryId, total }) => (
          <li key={categoryId ?? 'none'} className="border-b border-rule">
            {categoryId !== null && categoryId === search.category ? (
              <p className={cx(line, 'text-quiet')}><span>{t.categories.rest}</span>{bar(total)}{money(total)}</p>
            ) : (
              <Link to="/rows" search={{ ...search, category: categoryId ?? 'none', page: undefined }} className={cx(line, 'group')}>
                <span className="min-w-0 break-words underline decoration-edge underline-offset-4 group-hover:decoration-ink">{categoryId === null ? r.unsorted : byId.get(categoryId)?.name}</span>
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
