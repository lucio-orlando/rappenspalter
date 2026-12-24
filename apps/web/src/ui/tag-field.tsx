import { useQuery } from '@tanstack/react-query'
import { matchesWords, type RowDto, spendingSplits, type TagDto } from '@rappen/core'
import { type FormEvent, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, tagsQuery, useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, Input } from './basics.tsx'
import { Dialog } from './dialog.tsx'
import { useAction } from './use-action.ts'

/** As many as fit a window without scrolling. The others are found by their name. */
const OFFERED = 8

interface Tagging {
  rows: RowDto[]
  onDone?: () => void
  /** For a list that is not asked for again: these rows have the tag now, or no longer. */
  onChange?: (ids: string[], tagId: string, on: boolean) => void
  /** Said only to a screen reader, where a message would lie over what comes next. */
  quiet?: boolean
}

/**
 * The tags all of these rows have, to take away or to add to. Only spending gets new ones, so that a tag always adds up.
 */
export function useTagging({ rows, onDone, onChange, quiet = false }: Tagging) {
  const { byId } = useCategories()
  const { data: tags } = useQuery(tagsQuery)
  const act = useAction()
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const own = (tags ?? []).filter((tag) => rows.every((row) => row.tags.includes(tag.id)))
  const spending = rows.every((row) => spendingSplits(row, byId).length > 0)

  const change = async (id: string, ids: string[], on: boolean) => {
    await api.post(`/tags/${id}/rows`, { add: on ? ids : [], remove: on ? [] : ids })
    onChange?.(ids, id, on)
  }
  const done = (text: string) => ({
    onSuccess: () => {
      setOpen(false)
      setSaid(text)
      onDone?.()
    },
  })
  /** Without an id the tag is new, and is made first. */
  const add = (tag: { name: string; id?: string }) => {
    let id = tag.id
    // Rows that have it already are not touched, also not by the Undo.
    const ids = rows.filter((row) => !id || !row.tags.includes(id)).map((row) => row.id)
    const say = t.tags.added(tag.name)
    act.mutate({
      run: async () => {
        id ??= (await api.post<TagDto>('/tags', { name: tag.name })).id
        await change(id, ids, true)
      },
      ...(quiet ? {} : { say }),
      taken: t.tags.taken,
      undo: async () => {
        await change(id!, ids, false)
        // Made for this row, so it goes too, unless something else has got it since.
        if (!tag.id && (await api.get<TagDto[]>('/tags')).some((x) => x.id === id && x.count === 0)) await api.delete(`/tags/${id}`)
      },
    }, done(say))
  }
  const remove = (tag: TagDto) => {
    const ids = rows.map((row) => row.id)
    const say = t.tags.removed(tag.name)
    act.mutate({ run: () => change(tag.id, ids, false), ...(quiet ? {} : { say }), ...(spending ? { undo: () => change(tag.id, ids, true) } : {}) }, done(say))
  }
  return { tags, own, spending, add, remove, busy: act.isPending, open, setOpen, said: quiet ? said : '' }
}

/** What the rows have, and the way to more. */
export function Tags({ tagging: { tags, own, spending, add, remove, busy, open, setOpen, said }, lead }: { tagging: ReturnType<typeof useTagging>; lead?: string }) {
  return (
    <>
      {own.map((tag) => (
        <Button key={tag.id} className="!px-3" disabled={busy} aria-label={t.tags.remove(tag.name)} onClick={() => remove(tag)}>
          <span className="min-w-0 break-words">{tag.name}</span>
          <svg aria-hidden viewBox="0 0 16 16" className="size-3 shrink-0 stroke-current stroke-2"><path d="m2 2 12 12M14 2 2 14" /></svg>
        </Button>
      ))}
      {spending && <Button kind="quiet" disabled={busy || !tags} onClick={() => setOpen(true)}>{t.tags.addOne}</Button>}
      <span role="status" className="sr-only">{said}</span>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.tags.addOne} lead={lead}>
        <Picker tags={tags ?? []} has={own.map((tag) => tag.id)} busy={busy} onPick={add} />
      </Dialog>
    </>
  )
}

/** In a window, under a heading of its own. */
export function TagField(props: Tagging) {
  const tagging = useTagging(props)
  if (!tagging.spending && tagging.own.length === 0) return null
  return (
    <div>
      <p className="mb-1 text-small font-medium text-quiet">{t.tags.title}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2"><Tags tagging={tagging} /></div>
    </div>
  )
}

/** The latest tags, or the ones that are typed, and a new one when there is none of that name. */
function Picker({ tags, has, busy, onPick }: { tags: TagDto[]; has: string[]; busy: boolean; onPick: (tag: { name: string; id?: string }) => void }) {
  const { data: me } = useQuery(meQuery)
  const [typed, setTyped] = useState('')
  const name = typed.trim()
  const same = tags.find((tag) => tag.name.toLowerCase() === name.toLowerCase())
  const found = tags.filter((tag) => !has.includes(tag.id) && (!name || matchesWords(tag.name, name))).slice(0, OFFERED)
  const onThis = same !== undefined && has.includes(same.id)
  const make = () => !busy && onPick({ name })
  // Enter takes the tag of that name, or else the first one shown. A new one only when none fits.
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy || !name || onThis) return
    const first = same ?? found[0]
    if (first) onPick({ id: first.id, name: first.name })
    else make()
  }
  return (
    <form onSubmit={submit}>
      <Input type="search" aria-label={t.tags.findOrName} placeholder={t.tags.findOrName} maxLength={40} autoComplete="off" enterKeyHint="done" value={typed} onChange={(e) => setTyped(e.target.value)} />
      <ul className="mt-3 border-t border-rule empty:hidden">
        {found.map((tag) => (
          <li key={tag.id} className="border-b border-rule">
            <button type="button" disabled={busy} onClick={() => onPick({ id: tag.id, name: tag.name })} className="flex min-h-12 w-full items-center py-2 text-left break-words hover:bg-rule/50">{tag.name}</button>
          </li>
        ))}
      </ul>
      {onThis && <p role="status" className="mt-4 text-quiet">{t.tags.onThis}</p>}
      {name && !same && <Button kind="primary" className="mt-4" disabled={busy} onClick={make}>{t.tags.create(name)}</Button>}
      <p className="mt-4 text-small text-quiet">{t.tags.shared(me?.partnerName ?? '')}</p>
    </form>
  )
}
