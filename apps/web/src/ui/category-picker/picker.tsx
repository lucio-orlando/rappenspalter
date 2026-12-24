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
import { isTouch, type Option, OptionButton, Shelf } from './option.tsx'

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

/** So long in ms can the two taps of a double one be apart. */
const DOUBLE = 300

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

  /** Hidden, or in one that is: shown again together with what it is in, and taken. */
  const unhide = useMutation({
    mutationFn: async (category: CategoryDto) => {
      for (const c of [byId.get(category.parentId ?? ''), category]) if (c?.hidden) await api.put(`/categories/${c.id}`, { name: c.name, hidden: false })
      await client.invalidateQueries({ queryKey: categoriesQuery.queryKey })
      return category.id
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
  // Without an arrow, the mark is on what is chosen, as this level shows it.
  const chosen = byId.get(main ? (above === main.id ? value : main.id) : (above ?? value))
  const start = chosen && shown(chosen) ? chosen.id : value === 'none' && !main ? value : null
  // The first result is ready for Enter.
  const active = moved ?? (typed ? (results[0]?.key ?? null) : start)
  /** One id per place, or a screen reader takes the same category on the next level for the same thing and stays silent. */
  const place = `${listId}-${typed ? 'found' : (level ?? 'all')}`
  const same = (c: CategoryDto) => c.name.toLowerCase() === typed.toLowerCase()
  const siblings = main ? partsOf(main.id) : mains
  const hidden = typed && purpose === 'sort' ? ([...siblings, ...list].find((c) => same(c) && !shown(c)) ?? null) : null
  const said = !typed ? (main ? `${main.name}, ${t.categories.partCount(partsOf(main.id).filter(shown).length)}` : t.rows.allCategories)
    : results.length > 0 ? [t.picker.found(results.length), ...(hidden ? [t.picker.hidden(name(hidden.id))] : [])].join('. ') : hidden ? t.picker.hidden(name(hidden.id)) : t.picker.nothing(typed)

  const scroller = () => box.current?.closest('[role=dialog]')
  /** How far the first level was scrolled, for the way back. */
  const left = useRef(0)
  const settled = useRef(level)
  const go = (to: string | null, mark: string) => {
    if (to) left.current = scroller()?.scrollTop ?? 0
    setLevel(to)
    // What is typed stays, and with it the mark on its first result.
    setMoved(typed ? null : mark)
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
    const target = isTouch() && !search.current?.value ? box.current?.querySelector<HTMLElement>('[data-active=true]') : search.current
    target?.focus({ preventScroll: true })
    // The second tap of a double one must not fall on what has just appeared under it.
    // Only what is in the window: a tap on the veil behind it would close it.
    const areas = [...box.current!.parentElement!.children] as HTMLElement[]
    const listen = (value: string) => areas.forEach((area) => (area.style.pointerEvents = value))
    listen('none')
    const timer = setTimeout(listen, DOUBLE, '')
    return () => {
      clearTimeout(timer)
      listen('')
    }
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
    if (key === 'Enter' && (onList || event.repeat)) {
      event.preventDefault()
      // A key held down must not decide one thing after the other.
      if (!event.repeat) current?.click()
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
  const draw = (o: Option, look?: string) => <OptionButton key={o.key} option={o} id={`${place}-${o.key}`} active={o.key === active} marked={moved !== null || typed !== ''} className={look} />
  const isNew = !siblings.some(same)

  return (
    // A click beside the choices, or during that pause, must not take the focus out of the search.
    <div onKeyDown={onKeyDown} onMouseDown={(event) => event.target === event.currentTarget && event.preventDefault()}>
      <div className="sticky top-0 z-10 -mx-1 -mt-3 bg-sheet px-1 pt-1 pb-3">
        <Input
          ref={search} role="combobox" aria-label={t.picker.search} aria-expanded={!typed || results.length > 0} aria-controls={!typed || results.length > 0 ? place : undefined} aria-autocomplete="list"
          aria-activedescendant={active ? `${place}-${active}` : undefined}
          autoComplete="off" enterKeyHint="done" maxLength={40} placeholder={t.picker.hint} value={query}
          onChange={(e) => type(e.target.value)}
        />
        {main && (
          <Button kind="quiet" className="mt-1 -mb-2 !justify-start text-left" onClick={back}>
            <svg aria-hidden viewBox="0 0 8 12" className="w-2 shrink-0 fill-none stroke-current stroke-2"><path d="m6.500 1-5 5 5 5" /></svg>
            {t.picker.back}
          </Button>
        )}
      </div>
      <div ref={box} className="pt-1">
        {/* Always there, or a screen reader does not notice that it changes. */}
        <p role="status" className={typed && results.length === 0 ? 'break-words' : 'sr-only'}>{said}</p>
        {typed ? (
          <>
            {results.length > 0 && <div role="listbox" id={place} aria-label={t.picker.results} className="grid gap-2">{results.map((o) => draw(o))}</div>}
            <Missing
              typed={typed} found={results.length} busy={add.isPending || unhide.isPending} inside={main?.name ?? null}
              {...(hidden ? { hidden: name(hidden.id), onShow: () => unhide.mutate(hidden) } : {})}
              {...(purpose === 'sort' && isNew ? { onAdd: (kind) => add.mutate(main ? { name: typed, parentId: main.id } : { name: typed, parentId: null, kind }) } : {})}
            />
          </>
        ) : main ? (
          <>
            <h3 id={`${place}-name`} className="mb-3 text-lead font-semibold tracking-tight break-words">{main.name}</h3>
            <div role="listbox" id={place} aria-labelledby={`${place}-name`} className="grid grid-cols-2 gap-2">
              {draw(whole(main), 'col-span-2')}
              {partsOf(main.id).filter(shown).map((part) => draw(option(part)))}
            </div>
          </>
        ) : (
          <div role="listbox" id={place} aria-label={t.picker.title} className="grid gap-6">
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
