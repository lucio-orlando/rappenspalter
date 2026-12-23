import { type CategoryDto, type CategoryKind, searchCategories } from '@rappen/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.ts'
import { categoriesQuery, useCategories } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Input } from '../basics.tsx'
import { useToast } from '../toast.tsx'
import { Missing } from './missing.tsx'
import { isFirstColumn, neighbour } from './neighbour.ts'
import { type Option, OptionButton, Shelf } from './option.tsx'

/** Invested and Income are one category each, so they share a heading. */
const SHELVES: readonly { name: string; kinds: readonly CategoryKind[] }[] = [
  { name: t.overview.flexible, kinds: ['FLEXIBLE'] }, { name: t.overview.fixed, kinds: ['FIXED'] }, { name: t.picker.noSpending, kinds: ['INVESTED', 'INCOME'] },
]

/**
 * `sort` is for rows, and can add what is missing. `filter` shows hidden ones too, since old rows are in them.
 * `savings` are measured for a whole category, so there are no subcategories.
 */
export interface PickerProps {
  value: string
  onPick: (id: string) => void
  purpose?: 'sort' | 'filter' | 'savings'
}

/** On a phone the keyboard would cover the list, and most people only need a tap. */
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches

/** Two levels in one window: the categories, and the subcategories of the one that was opened. The search looks everywhere. */
export function Picker({ value, onPick, purpose = 'sort' }: PickerProps) {
  const { list, mains, partsOf, name, byId, isOffered } = useCategories()
  const listId = useId()
  const client = useQueryClient()
  const toast = useToast()
  const box = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const above = byId.get(value)?.parentId ?? null
  const [query, setQuery] = useState('')
  const [moved, setMoved] = useState<string | null>(null)
  const [level, setLevel] = useState(purpose === 'savings' ? null : above)
  const main = byId.get(level ?? '') ?? null
  const add = useMutation({
    mutationFn: async (category: { name: string; parentId: string } | { name: string; parentId: null; kind: 'FLEXIBLE' | 'FIXED' }) => {
      const { id } = await api.post<CategoryDto>('/categories', category)
      await client.invalidateQueries({ queryKey: categoriesQuery.queryKey })
      return id
    },
    onSuccess: onPick,
    onError: toast.fail,
  })

  // What is chosen stays on the list, also when it is hidden by now.
  const shown = (c: CategoryDto) =>
    purpose === 'savings' ? isOffered(c) && !c.parentId && (c.kind === 'FLEXIBLE' || c.kind === 'FIXED') : purpose === 'filter' || isOffered(c) || c.id === value || c.id === above
  const option = (c: CategoryDto): Option => ({ key: c.id, label: name(c.id), text: c.name, chosen: c.id === value, take: () => onPick(c.id) })
  const mainOption = (c: CategoryDto): Option => {
    const parts = partsOf(c.id).filter(shown).length
    if (parts === 0) return option(c)
    const inside = c.id === above ? value : null
    return { ...option(c), label: `${name(inside ?? c.id)}, ${t.categories.partCount(parts)}`, note: inside ? byId.get(inside)?.name : undefined, chosen: c.id === value || inside !== null, opens: true, take: () => go(c.id, c.id) }
  }
  /** The category as a whole has the id of the category, so the mark stays on it from one level to the other. */
  const whole = (c: CategoryDto): Option => {
    const text = purpose === 'filter' ? t.picker.everythingIn(c.name) : t.picker.inGeneral(c.name)
    return { ...option(c), label: text, text }
  }
  const special = (id: string, text: string): Option => ({ key: id || 'all', label: text, text, chosen: id === value, take: () => onPick(id) })

  const typed = query.trim()
  const results = searchCategories(list, typed, shown).map((id): Option => ({ ...option(byId.get(id)!), text: name(id) }))
  // The first result is ready for Enter. In the whole list nothing is marked until an arrow is pressed.
  const active = moved ?? (typed ? (results[0]?.key ?? null) : value || null)

  const scroller = () => box.current?.closest('[role=dialog]')
  /** How far the first level was scrolled, for the way back. */
  const left = useRef(0)
  const settled = useRef(level)
  const go = (to: string | null, mark: string) => {
    if (to) left.current = scroller()?.scrollTop ?? 0
    setLevel(to)
    setMoved(mark)
  }
  const back = () => go(null, level!)
  const type = (text: string) => {
    setQuery(text)
    setMoved(null)
  }
  // What was tapped is gone with its level, so the focus gets a new place before anybody notices.
  useLayoutEffect(() => {
    if (settled.current === level) return
    settled.current = level
    scroller()?.scrollTo({ top: level ? 0 : left.current })
    const target = isTouch() ? box.current?.querySelector<HTMLElement>('[data-active=true]') : search.current
    target?.focus({ preventScroll: true })
  }, [level])
  useEffect(() => {
    box.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active, level])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    const { key } = event
    // One step back at a time: the search, the level, and then the window closes itself.
    if (key === 'Escape' && (query || main)) {
      event.stopPropagation()
      if (query) type('')
      else back()
      return
    }
    const options = [...(box.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])]
    const current = options.find((o) => o.dataset['active'] === 'true')
    const target = event.target as HTMLElement
    const onList = target === search.current || target.role === 'option'
    if (key === 'Enter' && onList) {
      event.preventDefault()
      current?.click()
      return
    }
    // While something is typed, left and right belong to the text.
    if (!/^Arrow(Up|Down)$/.test(key) && (typed || !/^Arrow(Left|Right)$/.test(key))) return
    event.preventDefault()
    if (key === 'ArrowLeft' && main && (!current || isFirstColumn(options, current))) return back()
    const next = current ? neighbour(options, current, key) : options[0]
    if (!next) return
    setMoved(next.dataset['key']!)
    if (target !== search.current) next.focus()
  }
  const draw = (o: Option, look?: string) => <OptionButton key={o.key} option={o} id={`${listId}-${o.key}`} active={o.key === active} marked={moved !== null || typed !== ''} className={look} />
  const isNew = !(main ? partsOf(main.id) : mains).some((c) => c.name.toLowerCase() === typed.toLowerCase())

  return (
    <div onKeyDown={onKeyDown}>
      <div className="sticky top-0 z-10 -mx-1 -mt-3 bg-sheet px-1 pt-1 pb-3">
        <Input
          ref={search} role="combobox" aria-label={t.picker.search} aria-expanded={!typed || results.length > 0} aria-controls={!typed || results.length > 0 ? listId : undefined} aria-autocomplete="list"
          aria-activedescendant={active ? `${listId}-${active}` : undefined}
          autoComplete="off" enterKeyHint="done" maxLength={40} placeholder={t.picker.hint} value={query}
          onChange={(e) => type(e.target.value)}
        />
        {main && !typed && (
          <Button kind="quiet" className="mt-1 -mb-2 !justify-start text-left" onClick={back}>
            <svg aria-hidden viewBox="0 0 8 12" className="w-2 shrink-0 fill-none stroke-current stroke-2"><path d="m6.500 1-5 5 5 5" /></svg>
            {t.picker.back}
          </Button>
        )}
      </div>
      <div ref={box} className="pt-1">
        {typed ? (
          <>
            {results.length > 0 && <div role="listbox" id={listId} aria-label={t.picker.results} className="grid gap-2">{results.map((o) => draw(o))}</div>}
            <Missing
              typed={typed} found={results.length} busy={add.isPending} inside={main?.name ?? null}
              {...(purpose === 'sort' && isNew ? { onAdd: (kind) => add.mutate(main ? { name: typed, parentId: main.id } : { name: typed, parentId: null, kind }) } : {})}
            />
          </>
        ) : main ? (
          <>
            <h3 id={`${listId}-name`} className="mb-3 text-lead font-semibold tracking-tight break-words">{main.name}</h3>
            <div role="listbox" id={listId} aria-labelledby={`${listId}-name`} className="grid grid-cols-2 gap-2">
              {draw(whole(main), 'col-span-2')}
              {partsOf(main.id).filter(shown).map((part) => draw(option(part)))}
            </div>
          </>
        ) : (
          <div role="listbox" id={listId} aria-label={t.picker.title} className="grid gap-6">
            {purpose === 'filter' && <div role="group" aria-label={t.rows.allCategories} className="grid grid-cols-2 gap-2">{draw(special('', t.rows.allCategories))}{draw(special('none', t.rows.unsorted))}</div>}
            {SHELVES.map(({ name: shelf, kinds }) => {
              const here = mains.filter((c) => kinds.includes(c.kind) && shown(c))
              return here.length > 0 && <Shelf key={shelf} name={shelf}>{here.map((c) => draw(mainOption(c)))}</Shelf>
            })}
          </div>
        )}
      </div>
    </div>
  )
}
