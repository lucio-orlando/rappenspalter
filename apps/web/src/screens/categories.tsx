import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type CategoryDto, type CategoryKind, searchCategories } from '@rappen/core'
import { type FormEvent, useRef, useState } from 'react'
import { api } from '../lib/api.ts'
import { categoriesQuery, meQuery, useCategories, useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Choice, cx, ErrorNote, Field, Input, Loading, messageFor, Placeholder, ScreenTitle } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { SortAgain } from '../ui/sort-again.tsx'
import { useToast } from '../ui/toast.tsx'

const c = t.categories
const KINDS: readonly { kind: CategoryKind; name: string }[] = [
  { kind: 'FLEXIBLE', name: t.overview.flexible }, { kind: 'FIXED', name: t.overview.fixed },
  { kind: 'INVESTED', name: c.invested }, { kind: 'INCOME', name: c.income },
]
/** There is only one of each, and the totals need them. */
const mayHide = (category: CategoryDto) => category.parentId !== null || category.kind === 'FIXED' || category.kind === 'FLEXIBLE'
/** Hidden ones stay within reach, but behind the others. */
const hiddenLast = (list: CategoryDto[]) => [...list.filter((x) => !x.hidden), ...list.filter((x) => x.hidden)]
const rowId = (id: string) => `category-${id}`
type Open = { what: 'new'; parent: CategoryDto | null } | { what: 'edit'; category: CategoryDto }

export function CategoriesScreen() {
  const { data: me } = useQuery(meQuery)
  const { error, isPending, refetch } = useQuery(categoriesQuery)
  const { list, mains, partsOf, name, byId } = useCategories()
  const [open, setOpen] = useState<Open | null>(null)
  const [typed, setTyped] = useState('')
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  /** A search opens what fits. Without it everything is as it was before. */
  const [foundOpen, setFoundOpen] = useState<ReadonlySet<string>>(new Set())
  const searchField = useRef<HTMLInputElement>(null)
  const edited = useRef<string | null>(null)
  /** What was just added gets the focus when the window closes. */
  const added = useRef<string | null>(null)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (isPending) return <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-12 h-96 max-w-2xl" /></Loading>

  const searching = typed.trim() !== ''
  const results = searching ? searchCategories(list, typed, () => true) : []
  const found = new Set(results)
  const partsIn = (main: CategoryDto) => {
    const parts = partsOf(main.id)
    const fitting = parts.filter((part) => found.has(part.id))
    const isPart = fitting.length > 0 && fitting.length < parts.length
    return isPart ? { parts: hiddenLast(fitting), fitting: fitting.length, count: parts.length } : { parts: hiddenLast(parts), count: parts.filter((part) => !part.hidden).length }
  }
  // While searching, the best match comes first. Otherwise everything has its place.
  const listed = searching ? [...new Set(results.map((id) => byId.get(id)!.parentId ?? id))].map((id) => byId.get(id)!) : mains
  const kinds = searching ? [...new Set(listed.map((main) => main.kind))].map((kind) => KINDS.find((k) => k.kind === kind)!) : KINDS
  const search = (text: string) => {
    setTyped(text)
    const hits = new Set(text.trim() ? searchCategories(list, text, () => true) : [])
    setFoundOpen(new Set(mains.filter((main) => partsOf(main.id).some((part) => hits.has(part.id))).map((main) => main.id)))
  }
  const toggle = (id: string) => (searching ? setFoundOpen : setUnfolded)((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const openWindow = (next: Open) => {
    edited.current = next.what === 'edit' ? next.category.id : null
    setOpen(next)
  }
  const onAdded = ({ id, parentId }: CategoryDto) => {
    added.current = id
    // The search may not fit what is new.
    setTyped('')
    if (parentId) setUnfolded((before) => new Set(before).add(parentId))
    setOpen(null)
  }
  return (
    <div className="max-w-2xl">
      <ScreenTitle>{c.title}</ScreenTitle>
      <p className="mt-2 max-w-xl text-quiet">{c.lead(me?.partnerName ?? '')}</p>
      <SortAgain className="mt-6" />
      <div className="mt-6 flex flex-wrap gap-3">
        <div className="min-w-60 flex-1"><Input ref={searchField} type="search" aria-label={t.picker.search} placeholder={t.picker.hint} value={typed} onChange={(e) => search(e.target.value)} /></div>
        <Button kind="primary" onClick={() => openWindow({ what: 'new', parent: null })}>{c.add}</Button>
      </div>
      <p role="status" className={searching && !results.length ? 'mt-8 break-words text-quiet' : 'sr-only'}>{!searching ? '' : results.length ? t.picker.found(results.length) : t.picker.nothing(typed.trim())}</p>
      {kinds.map(({ kind, name: heading }) => {
        const own = hiddenLast(listed.filter((main) => main.kind === kind))
        return own.length > 0 && (
          <section key={kind} aria-label={heading} className="mt-10">
            <h2 className="text-lead font-semibold tracking-tight">{heading}</h2>
            {!searching && <p className="text-small text-quiet">{c.about[kind]}</p>}
            <ul className="mt-3 border-t border-rule">
              {own.map((main) => (
                <Main key={main.id} main={main} {...partsIn(main)} isOpen={(searching ? foundOpen : unfolded).has(main.id)} onToggle={() => toggle(main.id)} onOpen={openWindow} />
              ))}
            </ul>
          </section>
        )
      })}
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.what === 'edit' ? name(open.category.id) : open?.parent ? c.newIn(open.parent.name) : c.add}
        onCloseAutoFocus={(event) => {
          const gone = edited.current !== null && !document.getElementById(rowId(edited.current))
          // With its new name it may not fit the search any more.
          const place = added.current ? document.getElementById(rowId(added.current)) : gone ? searchField.current : null
          added.current = null
          if (!place) return
          event.preventDefault()
          place.focus()
        }}
      >
        {open?.what === 'new' && <NewForm key={open.parent?.id ?? 'main'} parent={open.parent} done={onAdded} />}
        {open?.what === 'edit' && <EditForm key={open.category.id} category={open.category} done={() => setOpen(null)} />}
      </Dialog>
    </div>
  )
}

/** One line until it is opened. Inside are its subcategories, and what can be done with it. */
function Main({ main, parts, fitting, count, isOpen, onToggle, onOpen }: { main: CategoryDto; parts: CategoryDto[]; fitting?: number; count: number; isOpen: boolean; onToggle: () => void; onOpen: (open: Open) => void }) {
  const edit = mayHide(main) ? c.edit : c.rename
  /** While searching, how many of them fit. */
  const say = (all: number | string) => (fitting ? c.someOf(fitting, all) : all)
  return (
    <li className="border-b border-rule">
      <button type="button" id={rowId(main.id)} aria-expanded={isOpen} onClick={onToggle} className={cx('flex min-h-12 w-full items-center justify-between gap-4 py-1.5 text-left font-medium', main.hidden && 'text-quiet')}>
        <span className="min-w-0 break-words">{main.name}</span>{' '}
        <span className="flex shrink-0 items-center gap-3 font-normal text-quiet tabular-nums">
          {count > 0 && <span><span aria-hidden>{say(count)}</span><span className="sr-only">{say(c.partCount(count))}</span></span>}{' '}
          {main.hidden && <span className="text-small">{c.hidden}</span>}
          <svg aria-hidden viewBox="0 0 12 8" className={cx('w-3 fill-none stroke-quiet stroke-2 transition-transform duration-150', isOpen && 'rotate-180')}><path d="m1 1.500 5 5 5-5" /></svg>
        </span>
      </button>
      {isOpen && (
        <div className="mb-4 ml-1 border-l border-rule pl-5">
          <div className="flex flex-wrap gap-x-7">
            {!main.hidden && <Button kind="quiet" onClick={() => onOpen({ what: 'new', parent: main })}>{c.addPart}</Button>}
            <Button kind="quiet" aria-label={`${edit}: ${main.name}`} onClick={() => onOpen({ what: 'edit', category: main })}>{edit}</Button>
          </div>
          <ul aria-label={main.name} className="empty:hidden">
            {parts.map((part) => (
              <li key={part.id}>
                <button type="button" id={rowId(part.id)} onClick={() => onOpen({ what: 'edit', category: part })} className={cx('group flex min-h-11 w-full items-center justify-between gap-4 text-left', part.hidden && 'text-quiet')}>
                  <span className="min-w-0 break-words underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{part.name}</span>{' '}
                  {part.hidden && <span className="shrink-0 text-small">{c.hidden}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

/** Names appear on every screen, so everything is asked for again. */
function useChange<T>(done: (result: T) => void) {
  const client = useQueryClient()
  const refresh = useRefreshLedger()
  const toast = useToast()
  return useMutation({
    mutationFn: async ({ run, say }: { run: () => Promise<T>; say: string }) => ({ result: await run(), say }),
    onSuccess: async ({ result, say }) => {
      await Promise.all([client.invalidateQueries({ queryKey: categoriesQuery.queryKey }), refresh()])
      toast.say(say)
      done(result)
    },
  })
}

const NameField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
  <Field label={c.name}>{(id) => <Input id={id} required maxLength={40} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
)
const Problem = ({ error }: { error: unknown }) => (error ? <p role="alert" className="text-red">{messageFor(error)}</p> : null)

function NewForm({ parent, done }: { parent: CategoryDto | null; done: (made: CategoryDto) => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'FLEXIBLE' | 'FIXED'>('FLEXIBLE')
  const change = useChange(done)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    change.mutate({ run: () => api.post<CategoryDto>('/categories', parent ? { name, parentId: parent.id } : { name, parentId: null, kind }), say: c.added(name.trim()) })
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-5">
      <NameField value={name} onChange={setName} />
      {parent && <p className="-mt-2 text-small text-quiet">{c.partHint(parent.name)}</p>}
      {!parent && (
        <div>
          <Choice label={c.kind} value={kind} options={[['FLEXIBLE', t.overview.flexible], ['FIXED', t.overview.fixed]]} onChange={setKind} />
          <p className="mt-2 text-small text-quiet">{c.about[kind]}</p>
        </div>
      )}
      <Problem error={change.error} />
      <Button type="submit" kind="primary" className="justify-self-start" disabled={change.isPending}>{c.addIt}</Button>
    </form>
  )
}

function EditForm({ category, done }: { category: CategoryDto; done: () => void }) {
  const full = useCategories().name(category.id)
  const [name, setName] = useState(category.name)
  const change = useChange(done)
  const put = (next: { name: string; hidden: boolean }, say: string) => change.mutate({ run: () => api.put(`/categories/${category.id}`, next), say })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    put({ name, hidden: category.hidden }, c.saved)
  }
  return (
    <div className="grid grid-cols-1 gap-6">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4">
        <NameField value={name} onChange={setName} />
        <Problem error={change.error} />
        <Button type="submit" kind="primary" className="justify-self-start" disabled={change.isPending || name.trim() === category.name}>{c.save}</Button>
      </form>
      {mayHide(category) && (
        <div className="border-t border-rule pt-3">
          <Button kind="quiet" disabled={change.isPending} onClick={() => put({ name: category.name, hidden: !category.hidden }, category.hidden ? c.shown(full) : c.wasHidden(full))}>{category.hidden ? c.show : c.hide}</Button>
          {!category.hidden && <p className="text-small text-quiet">{c.hideHint}</p>}
        </div>
      )}
    </div>
  )
}
