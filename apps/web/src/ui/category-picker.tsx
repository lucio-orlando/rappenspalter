import { type CategoryDto, type CategoryKind, searchCategories } from '@rappen/core'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { api } from '../lib/api.ts'
import { language } from '../lib/language.ts'
import { categoriesQuery, useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, CONTROL, cx, Input } from './basics.tsx'
import { Dialog } from './dialog.tsx'
import { useToast } from './toast.tsx'

export const CATEGORY_GROUPS: readonly { kind: CategoryKind; name: string }[] = [
  { kind: 'FLEXIBLE', name: t.overview.flexible }, { kind: 'FIXED', name: t.overview.fixed },
  { kind: 'INVESTED', name: t.categories.invested }, { kind: 'INCOME', name: t.categories.income },
]
/** Invested and Income are one category each, so they share a heading. */
const SHELVES: readonly { name: string; kinds: readonly CategoryKind[] }[] = [
  { name: t.overview.flexible, kinds: ['FLEXIBLE'] }, { name: t.overview.fixed, kinds: ['FIXED'] }, { name: t.picker.noSpending, kinds: ['INVESTED', 'INCOME'] },
]

/**
 * `sort` is for rows, and can add what is missing. `filter` shows hidden ones too, since old rows are in them.
 * `savings` are measured for a whole category, so there are no subcategories.
 */
type Purpose = 'sort' | 'filter' | 'savings'
interface PickerProps {
  value: string
  onPick: (id: string) => void
  purpose?: Purpose
}

/** Looks like the other fields, says what is chosen, and opens the picker. */
export function CategoryField({ id, label, describedBy, ...picker }: PickerProps & { id?: string; label: string; describedBy?: string | undefined }) {
  const { name, byId } = useCategories()
  const [open, setOpen] = useState(false)
  const filter = picker.purpose === 'filter'
  const chosen = byId.has(picker.value) ? name(picker.value) : filter ? (picker.value === 'none' ? t.rows.unsorted : t.rows.allCategories) : null
  const text = chosen ?? t.picker.title
  return (
    <>
      <button type="button" id={id} aria-label={`${label}: ${text}`} aria-describedby={describedBy} aria-haspopup="dialog" onClick={() => setOpen(true)} className={cx(CONTROL, 'flex items-center justify-between gap-3 py-1.5 text-left leading-tight')}>
        <span className={cx('min-w-0 break-words', !chosen && 'text-quiet')}>{text}</span>
        <svg aria-hidden viewBox="0 0 12 8" className="w-3 shrink-0 fill-none stroke-quiet stroke-2"><path d="m1 1.500 5 5 5-5" /></svg>
      </button>
      <CategoryPicker {...picker} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

export function CategoryPicker({ open, onClose, onPick, onCloseAutoFocus, ...props }: PickerProps & { open: boolean; onClose: () => void; onCloseAutoFocus?: (event: Event) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title={t.picker.title} {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})} onOpenAutoFocus={(event) => {
      // On a phone the keyboard would cover the list, and most people only need a tap.
      event.preventDefault()
      const dialog = event.currentTarget as HTMLElement
      const search = window.matchMedia('(pointer: coarse)').matches ? null : dialog.querySelector('input')
      ;(search ?? dialog).focus()
    }}>
      <Picker {...props} onPick={(id) => { onPick(id); onClose() }} />
    </Dialog>
  )
}

interface Option {
  key: string
  /** The whole name, for people who do not see what is around it. */
  label: string
  text: string
  chosen: boolean
  take: () => void
  isNew?: boolean
}

function Picker({ value, onPick, purpose = 'sort' }: PickerProps) {
  const { list, mains, partsOf, name, byId, isOffered } = useCategories()
  const listId = useId()
  const client = useQueryClient()
  const toast = useToast()
  const box = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [moved, setMoved] = useState<string | null>(null)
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
    purpose === 'savings' ? isOffered(c) && !c.parentId && (c.kind === 'FLEXIBLE' || c.kind === 'FIXED') : purpose === 'filter' || isOffered(c) || c.id === value || c.id === byId.get(value)?.parentId
  const option = (c: CategoryDto): Option => ({ key: c.id, label: name(c.id), text: c.name, chosen: c.id === value, take: () => onPick(c.id) })
  const typed = query.trim()
  const results = searchCategories(list, typed, shown, language).flatMap(({ id, idea }): Option[] => {
    if (!idea) return [{ ...option(byId.get(id)!), text: name(id) }]
    if (purpose !== 'sort') return []
    const text = `${name(id)}: ${idea}`
    return [{ key: `${id}+${idea}`, label: t.categories.addIdea(text), text, chosen: false, isNew: true, take: () => !add.isPending && add.mutate({ name: idea, parentId: id }) }]
  })
  // The first result is ready for Enter. In the whole list nothing is, until an arrow is pressed.
  const active = moved ?? (typed ? (results[0]?.key ?? null) : value || null)

  useEffect(() => {
    box.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (event: KeyboardEvent) => {
    const options = [...(box.current?.querySelectorAll<HTMLElement>('[role=option]') ?? [])]
    const current = options.find((o) => o.dataset['active'] === 'true')
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      event.preventDefault()
      current?.click()
      return
    }
    // While something is typed, left and right belong to the text.
    if (!/^Arrow(Up|Down)$/.test(event.key) && (typed || !/^Arrow(Left|Right)$/.test(event.key))) return
    event.preventDefault()
    const next = current ? neighbour(options, current, event.key) : options[0]
    if (next) setMoved(next.dataset['key']!)
  }
  const draw = (o: Option, look?: string) => <OptionButton key={o.key} option={o} id={`${listId}-${o.key}`} active={o.key === active} marked={moved !== null || typed !== ''} className={look} />
  const special = (id: string, text: string): Option => ({ key: id || 'all', label: text, text, chosen: id === value, take: () => onPick(id) })

  return (
    <div onKeyDown={onKeyDown}>
      <div className="sticky top-0 z-10 -mx-1 -mt-3 bg-sheet px-1 pt-1 pb-3">
        <Input
          role="combobox" aria-label={t.picker.search} aria-expanded={!typed || results.length > 0} aria-controls={!typed || results.length > 0 ? listId : undefined} aria-autocomplete="list"
          aria-activedescendant={active ? `${listId}-${active}` : undefined}
          autoComplete="off" enterKeyHint="done" maxLength={40} placeholder={t.picker.hint} value={query}
          onChange={(e) => { setQuery(e.target.value); setMoved(null) }}
        />
      </div>
      {/* As tall as before while typing, so that the window does not jump. */}
      <div ref={box} className="min-h-[52dvh] pt-1">
        {typed ? (
          <>
            {results.length > 0 && <div role="listbox" id={listId} aria-label={t.picker.results} className="grid gap-2">{results.map((o) => draw(o))}</div>}
            <Missing typed={typed} found={results.length} busy={add.isPending} {...(purpose === 'sort' && !mains.some((c) => c.name.toLowerCase() === typed.toLowerCase()) ? { onAdd: (kind) => add.mutate({ name: typed, parentId: null, kind }) } : {})} />
          </>
        ) : (
          <div role="listbox" id={listId} aria-label={t.picker.title} className="grid gap-6">
            {purpose === 'filter' && <div role="group" aria-label={t.rows.allCategories} className="grid grid-cols-2 gap-2">{draw(special('', t.rows.allCategories))}{draw(special('none', t.rows.unsorted))}</div>}
            {SHELVES.map((shelf) => {
              const here = mains.filter((c) => shelf.kinds.includes(c.kind) && shown(c)).map((main) => ({ main, parts: partsOf(main.id).filter(shown) }))
              if (here.length === 0) return null
              // Those with subcategories need a whole line. Together at the end they leave no holes.
              const single = here.filter(({ parts }) => parts.length === 0)
              return (
                <Shelf key={shelf.name} name={shelf.name}>
                  {single.map(({ main }) => draw(option(main)))}
                  {here.filter(({ parts }) => parts.length > 0).map(({ main, parts }) => (
                    <div key={main.id} role="presentation" className="col-span-2 flex flex-wrap items-center gap-2 rounded-sm border border-rule p-1.5">
                      {draw(option(main), '!border-transparent !px-1.5')}
                      {parts.map((part) => draw(option(part), 'text-small'))}
                    </div>
                  ))}
                </Shelf>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function Shelf({ name, children }: { name: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} role="presentation" className="mb-2 text-small font-medium text-quiet">{name}</p>
      <div role="presentation" className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  )
}

/** The focus stays in the search. The arrows move a mark, as in every other search. */
const OptionButton = ({ option, id, active, marked, className }: { option: Option; id: string; active: boolean; marked: boolean; className?: string | undefined }) => (
  <button
    type="button" role="option" id={id} tabIndex={-1} aria-label={option.label} aria-selected={option.chosen} data-active={active} data-key={option.key} onClick={option.take}
    className={cx(
      'flex min-h-11 min-w-11 items-center justify-between gap-3 rounded-sm border px-3 py-1.5 text-left leading-tight transition-colors duration-100',
      option.chosen ? 'border-green bg-green font-semibold text-on-green' : 'border-rule hover:border-edge hover:bg-rule/50',
      active && marked && 'outline-2 outline-offset-1 outline-ink',
      className,
    )}
  >
    <span className="min-w-0 break-words">{option.text}</span>
    {option.isNew && <span className="shrink-0 text-small text-quiet">{t.picker.isNew}</span>}
  </button>
)

function Missing({ typed, found, busy, onAdd }: { typed: string; found: number; busy: boolean; onAdd?: (kind: 'FLEXIBLE' | 'FIXED') => void }) {
  return (
    <div className={cx(found > 0 && onAdd && 'mt-6 border-t border-rule pt-4')}>
      <p role="status" className={cx(found > 0 && 'sr-only')}>{found > 0 ? t.picker.found(found) : t.picker.nothing(typed)}</p>
      {onAdd && (
        <>
          <p className="text-small break-words text-quiet">{found > 0 ? t.picker.addAlso(typed) : t.picker.addLead}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button disabled={busy} onClick={() => onAdd('FLEXIBLE')}>{t.picker.addFlexible}</Button>
            <Button disabled={busy} onClick={() => onAdd('FIXED')}>{t.picker.addFixed}</Button>
          </div>
        </>
      )}
    </div>
  )
}

/** Up and down go to what is above and below on the screen, left and right to the one before and after. */
function neighbour(options: HTMLElement[], from: HTMLElement, key: string): HTMLElement | undefined {
  const at = options.indexOf(from)
  if (key === 'ArrowLeft') return options[at - 1]
  if (key === 'ArrowRight') return options[at + 1]
  const start = from.getBoundingClientRect()
  const down = key === 'ArrowDown'
  const away = (o: HTMLElement) => {
    const { top, bottom } = o.getBoundingClientRect()
    return down ? top - start.bottom : start.top - bottom
  }
  const beyond = options.filter((o) => o !== from && away(o) >= -1)
  const nearest = Math.min(...beyond.map(away))
  const line = beyond.filter((o) => away(o) < nearest + 4)
  const aside = (o: HTMLElement) => Math.abs(o.getBoundingClientRect().left - start.left)
  return line.sort((a, b) => aside(a) - aside(b))[0]
}
