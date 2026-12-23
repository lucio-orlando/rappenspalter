import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type CategoryDto, ideasFor } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { language } from '../lib/language.ts'
import { categoriesQuery, meQuery, useCategories, useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Choice, cx, ErrorNote, Field, Input, Loading, messageFor, Placeholder, ScreenTitle } from '../ui/basics.tsx'
import { CATEGORY_GROUPS } from '../ui/category-picker.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { useToast } from '../ui/toast.tsx'

const c = t.categories
type Open = { what: 'new'; parent: CategoryDto | null } | { what: 'edit'; category: CategoryDto }

export function CategoriesScreen() {
  const { data: me } = useQuery(meQuery)
  const { error, isPending, refetch } = useQuery(categoriesQuery)
  const { mains, partsOf } = useCategories()
  const [open, setOpen] = useState<Open | null>(null)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (isPending) return <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-12 h-96 max-w-2xl" /></Loading>
  const row = (category: CategoryDto) => (
    <button type="button" onClick={() => setOpen({ what: 'edit', category })} className={cx('group flex min-h-11 w-full items-center justify-between gap-4 text-left', category.hidden && 'text-quiet')}>
      <span className="min-w-0 break-words underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{category.name}</span>{' '}
      {category.hidden && <span className="shrink-0 text-small">{c.hidden}</span>}
    </button>
  )
  return (
    <div className="max-w-2xl">
      <ScreenTitle>{c.title}</ScreenTitle>
      <p className="mt-2 max-w-xl text-quiet">{c.lead(me?.partnerName ?? '')}</p>
      <Button kind="primary" className="mt-6" onClick={() => setOpen({ what: 'new', parent: null })}>{c.add}</Button>
      {CATEGORY_GROUPS.map(({ kind, name }) => (
        <section key={kind} aria-label={name} className="mt-12">
          <h2 className="text-lead font-semibold tracking-tight">{name}</h2>
          <p className="text-small text-quiet">{c.about[kind]}</p>
          <ul className="mt-3 border-t border-rule">
            {mains.filter((m) => m.kind === kind).map((main) => (
              <li key={main.id} className="border-b border-rule">
                {row(main)}
                {partsOf(main.id).length > 0 && <ul className="mb-2 ml-1 border-l border-rule pl-5">{partsOf(main.id).map((part) => <li key={part.id}>{row(part)}</li>)}</ul>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Dialog
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.what === 'edit' ? open.category.name : open?.parent ? c.newIn(open.parent.name) : c.add}
      >
        {open?.what === 'new' && <NewForm key={open.parent?.id ?? 'main'} parent={open.parent} done={() => setOpen(null)} />}
        {open?.what === 'edit' && <EditForm key={open.category.id} category={open.category} done={() => setOpen(null)} onAddPart={() => setOpen({ what: 'new', parent: open.category })} />}
      </Dialog>
    </div>
  )
}

/** Names appear on every screen, so everything is asked for again. */
function useChange(done: () => void) {
  const client = useQueryClient()
  const refresh = useRefreshLedger()
  const toast = useToast()
  return useMutation({
    mutationFn: async ({ run, say }: { run: () => Promise<unknown>; say: string }) => {
      await run()
      return say
    },
    onSuccess: async (say) => {
      await Promise.all([client.invalidateQueries({ queryKey: categoriesQuery.queryKey }), refresh()])
      toast.say(say)
      done()
    },
  })
}

const NameField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
  <Field label={c.name}>{(id) => <Input id={id} required maxLength={40} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
)
const Problem = ({ error }: { error: unknown }) => (error ? <p role="alert" className="text-red">{messageFor(error)}</p> : null)

function NewForm({ parent, done }: { parent: CategoryDto | null; done: () => void }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'FLEXIBLE' | 'FIXED'>('FLEXIBLE')
  const change = useChange(done)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    change.mutate({ run: () => api.post('/categories', parent ? { name, parentId: parent.id } : { name, parentId: null, kind }), say: c.added(name.trim()) })
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-5">
      <NameField value={name} onChange={setName} />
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

function EditForm({ category, done, onAddPart }: { category: CategoryDto; done: () => void; onAddPart: () => void }) {
  const [name, setName] = useState(category.name)
  const change = useChange(done)
  const put = (next: { name: string; hidden: boolean }, say: string) => change.mutate({ run: () => api.put(`/categories/${category.id}`, next), say })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    put({ name, hidden: category.hidden }, c.saved)
  }
  // There is only one of each, and the totals need them.
  const mayHide = category.parentId !== null || category.kind === 'FIXED' || category.kind === 'FLEXIBLE'
  return (
    <div className="grid grid-cols-1 gap-6">
      <form onSubmit={submit} className="grid grid-cols-1 gap-4">
        <NameField value={name} onChange={setName} />
        <Problem error={change.error} />
        <Button type="submit" kind="primary" className="justify-self-start" disabled={change.isPending || name.trim() === category.name}>{c.save}</Button>
      </form>
      {!category.parentId && !category.hidden && (
        <div className="border-t border-rule pt-5">
          <Button onClick={onAddPart}>{c.addPart}</Button>
          <p className="mt-2 text-small text-quiet">{c.partHint(category.name)}</p>
          <Ideas category={category} />
        </div>
      )}
      {mayHide && (
        <div className="border-t border-rule pt-3">
          <Button kind="quiet" disabled={change.isPending} onClick={() => put({ name: category.name, hidden: !category.hidden }, category.hidden ? c.shown(category.name) : c.wasHidden(category.name))}>{category.hidden ? c.show : c.hide}</Button>
          {!category.hidden && <p className="text-small text-quiet">{c.hideHint}</p>}
        </div>
      )}
    </div>
  )
}

/** The window stays open, so that several can be added in a row. What is there already, also hidden, is left out. */
function Ideas({ category }: { category: CategoryDto }) {
  const { partsOf } = useCategories()
  const change = useChange(() => {})
  const taken = new Set(partsOf(category.id).map((part) => part.name.toLowerCase()))
  const ideas = ideasFor(category.key, language).filter((name) => !taken.has(name.toLowerCase()))
  if (ideas.length === 0) return null
  return (
    <div className="mt-5">
      <p className="text-small text-quiet">{c.ideasLead}</p>
      <ul aria-label={c.ideas} className="mt-2 flex flex-wrap gap-2">
        {ideas.map((name) => (
          <li key={name}>
            <Button aria-label={c.addIdea(name)} disabled={change.isPending} onClick={() => change.mutate({ run: () => api.post('/categories', { name, parentId: category.id }), say: c.added(name) })}>
              <svg aria-hidden viewBox="0 0 16 16" className="mr-2 size-3.5 fill-none stroke-current stroke-2"><path d="M8 2v12M2 8h12" /></svg>
              {name}
            </Button>
          </li>
        ))}
      </ul>
      <Problem error={change.error} />
    </div>
  )
}
