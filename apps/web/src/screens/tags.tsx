import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { matchesWords, type TagDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api, ApiError } from '../lib/api.ts'
import { meQuery, tagsQuery, useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Empty, ErrorNote, Field, Input, Loading, messageFor, Money, Placeholder, ScreenTitle } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { SpendingTabs } from '../ui/spending-tabs.tsx'
import { isBehind } from '../ui/use-action.ts'

/** A list that fits on a screen or two is just a list. */
const SEARCHED = 8
const SHOWN = 20

export function TagsScreen() {
  const { data: tags, error, refetch } = useQuery(tagsQuery)
  const navigate = useNavigate()
  const refresh = useRefreshLedger()
  const [typed, setTyped] = useState('')
  const [all, setAll] = useState(false)
  const [naming, setNaming] = useState(false)
  const searching = typed.trim() !== ''
  const found = searching ? (tags ?? []).filter((tag) => matchesWords(tag.name, typed)) : (tags ?? [])
  const shown = all || searching ? found : found.slice(0, SHOWN)
  const create = async (name: string) => {
    const { id } = await api.post<TagDto>('/tags', { name })
    await refresh()
    await navigate({ to: '/tags/$id', params: { id } })
  }
  const newTag = <Button kind="primary" onClick={() => setNaming(true)}>{t.tags.new}</Button>
  return (
    <div className="max-w-2xl">
      <SpendingTabs active="tags" />
      <ScreenTitle>{t.tags.title}</ScreenTitle>
      {error ? (
        <div className="mt-8"><ErrorNote error={error} onRetry={() => void refetch()} /></div>
      ) : !tags ? (
        <Loading><Placeholder className="mt-8 h-64" /></Loading>
      ) : tags.length === 0 ? (
        <div className="mt-8">
          <Empty title={t.tags.empty.title} body={t.tags.empty.body}>{newTag}</Empty>
        </div>
      ) : (
        <>
          <p className="mt-2 max-w-xl text-quiet">{t.tags.lead}</p>
          <div className="mt-6">{newTag}</div>
          {tags.length > SEARCHED && <div className="mt-6 max-w-md"><Input type="search" aria-label={t.tags.search} placeholder={t.tags.search} value={typed} onChange={(e) => setTyped(e.target.value)} /></div>}
          {searching && found.length === 0 && <p role="status" className="mt-8 text-quiet">{t.tags.none(typed.trim())}</p>}
          <ul className="mt-8 border-t border-ink empty:hidden">
            {shown.map((tag) => (
              <li key={tag.id} className="border-b border-rule">
                <Link to="/tags/$id" params={{ id: tag.id }} className="group grid min-h-18 grid-cols-[minmax(0,1fr)_auto] content-center items-baseline gap-x-4 py-3">
                  <span className="min-w-0 text-lead font-semibold break-words underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge">{tag.name}</span>
                  <span className="text-right text-lead">{tag.count > 0 && <Money amount={tag.total} />}</span>
                  <span className="col-span-2 text-small text-quiet">{tag.firstDate && tag.lastDate ? `${t.tags.days(tag.firstDate, tag.lastDate)}, ${t.tags.rows(tag.count)}` : t.tags.unused}</span>
                </Link>
              </li>
            ))}
          </ul>
          {shown.length < found.length && <Button className="mt-4" onClick={() => setAll(true)}>{t.tags.showAll(found.length)}</Button>}
        </>
      )}
      <Dialog open={naming} onClose={() => setNaming(false)} title={t.tags.new}>
        <NameForm submit={t.tags.createIt} save={create} />
      </Dialog>
    </div>
  )
}

/** For a new tag and for a new name. A name that is taken is said next to the field. */
export function NameForm({ initial = '', submit, save }: { initial?: string; submit: string; save: (name: string) => Promise<unknown> }) {
  const { data: me } = useQuery(meQuery)
  const [name, setName] = useState(initial)
  const refresh = useRefreshLedger()
  // The partner may have taken the name or deleted the tag.
  const change = useMutation({ mutationFn: save, onError: (error) => void (isBehind(error) && refresh()) })
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (name.trim()) change.mutate(name.trim())
  }
  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-5">
      <Field label={t.tags.name} hint={t.tags.shared(me?.partnerName ?? '')}>
        {(id, describedBy) => <Input id={id} aria-describedby={describedBy} required maxLength={40} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      {change.error && <p role="alert" className="text-red">{change.error instanceof ApiError && change.error.code === 'name-taken' ? t.tags.taken : messageFor(change.error)}</p>}
      <Button type="submit" kind="primary" className="justify-self-start" disabled={change.isPending || !name.trim() || name.trim() === initial}>{submit}</Button>
    </form>
  )
}
