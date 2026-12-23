import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { matchesWords, type RuleDto } from '@rappen/core'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { categoriesQuery, meQuery, rulesQuery, useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, cx, ErrorNote, Field, Input, Loading, Placeholder, ScreenTitle } from '../ui/basics.tsx'
import { CategoryField } from '../ui/category-picker.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { useAction } from '../ui/use-action.ts'

const l = t.learned
const h = t.household
/** A list that fits on a screen or two is just a list. A longer one is folded into its categories. */
const SHORT = 15

const rangeOf = (r: RuleDto) => (r.minAmount !== null || r.maxAmount !== null ? h.ruleRange(r.minAmount, r.maxAmount) : null)

export function LearnedScreen() {
  const { data: me } = useQuery(meQuery)
  const { data: rules, error, refetch } = useQuery(rulesQuery)
  const categories = useQuery(categoriesQuery)
  const { mains, byId, name } = useCategories()
  const [typed, setTyped] = useState('')
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set())
  const [openId, setOpenId] = useState<string | null>(null)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!rules || categories.isPending) return <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-12 h-96 max-w-2xl" /></Loading>
  const partner = me?.partnerName ?? ''
  const searching = typed.trim() !== ''
  const found = searching ? rules.filter((r) => matchesWords(`${r.merchantName} ${name(r.categoryId)}`, typed)) : rules
  const flat = searching || rules.length <= SHORT
  const mainOf = (r: RuleDto) => byId.get(r.categoryId)?.parentId ?? r.categoryId
  const groups = flat ? [] : mains.map((main) => ({ main, own: rules.filter((r) => mainOf(r) === main.id) })).filter((g) => g.own.length > 0)
  const toggle = (id: string) => setUnfolded((before) => {
    const next = new Set(before)
    if (!next.delete(id)) next.add(id)
    return next
  })
  const open = rules.find((r) => r.id === openId) ?? null
  /** In its category, only the part of it is worth saying. */
  const row = (r: RuleDto) => {
    const category = byId.get(r.categoryId)
    const more = [flat ? name(r.categoryId) : category?.parentId ? category.name : null, rangeOf(r)].filter(Boolean).join(', ')
    return (
      <button type="button" onClick={() => setOpenId(r.id)} className={cx('group flex w-full items-center justify-between gap-4 text-left leading-tight', flat ? 'min-h-16 py-2.5' : 'min-h-11 py-1.5')}>
        <span className="min-w-0 break-words">
          <span className={cx('underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-edge', flat && 'font-medium')}>{r.merchantName}</span>{' '}
          {more && <span className="mt-0.5 block text-small text-quiet">{more}</span>}
        </span>
        {!r.mine && <span className="shrink-0 text-small text-quiet">{h.ruleBy(partner)}</span>}
      </button>
    )
  }
  return (
    <div className="max-w-2xl">
      <ScreenTitle>{h.rules}</ScreenTitle>
      <p className="mt-2 max-w-xl text-quiet">{rules.length ? l.lead : h.noRules}</p>
      {rules.length > 0 && <div className="mt-6 max-w-md"><Input type="search" aria-label={l.search} placeholder={l.search} value={typed} onChange={(e) => setTyped(e.target.value)} /></div>}
      {searching && found.length === 0 && <p role="status" className="mt-8 text-quiet">{l.none(typed.trim())}</p>}
      <ul className="mt-8 border-t border-rule empty:hidden">
        {flat && found.map((r) => <li key={r.id} className="border-b border-rule">{row(r)}</li>)}
        {groups.map(({ main, own }) => {
          const isOpen = unfolded.has(main.id)
          return (
            <li key={main.id} className="border-b border-rule">
              <h2>
                <button type="button" aria-expanded={isOpen} onClick={() => toggle(main.id)} className="flex min-h-14 w-full items-center justify-between gap-4 text-left font-semibold">
                  <span className="min-w-0 break-words">{main.name}</span>
                  <span className="flex shrink-0 items-center gap-3 font-normal text-quiet tabular-nums">
                    {own.length}
                    <svg aria-hidden viewBox="0 0 12 8" className={cx('w-3 fill-none stroke-quiet stroke-2 transition-transform duration-150', isOpen && 'rotate-180')}><path d="m1 1.500 5 5 5-5" /></svg>
                  </span>
                </button>
              </h2>
              {isOpen && <ul className="mb-3">{own.map((r) => <li key={r.id}>{row(r)}</li>)}</ul>}
            </li>
          )
        })}
      </ul>
      <Dialog open={open !== null} onClose={() => setOpenId(null)} title={open?.merchantName ?? ''} lead={open && l.rows(open.rows)}>
        {open && <Details key={open.id} rule={open} partner={partner} done={() => setOpenId(null)} />}
      </Dialog>
    </div>
  )
}

function Details({ rule, partner, done }: { rule: RuleDto; partner: string; done: () => void }) {
  const { name } = useCategories()
  const act = useAction()
  const [picked, setPicked] = useState(rule.categoryId)
  const range = rangeOf(rule)
  const goTo = (categoryId: string) => () => api.put(`/rules/${rule.id}`, { categoryId })
  const save = () => act.mutate({ run: goTo(picked), say: l.saved(rule.merchantName, name(picked)), undo: goTo(rule.categoryId) }, { onSuccess: done })
  return (
    <div className="grid grid-cols-1 gap-5">
      {rule.mine ? <Field label={l.goes}>{(id) => <CategoryField id={id} label={l.goes} value={picked} onPick={setPicked} />}</Field> : (
        <div>
          <p>{l.goes} <span className="font-semibold">{name(rule.categoryId)}</span></p>
          <p className="mt-1 text-small text-quiet">{l.theirs(partner)}</p>
        </div>
      )}
      {range && <p className="text-quiet">{l.only(range)}</p>}
      {picked !== rule.categoryId && (
        <div className="animate-enter border-l-4 border-green pl-4">
          <p>{l.moves(rule.rows)}</p>
          <Button kind="primary" className="mt-3" disabled={act.isPending} onClick={save}>{l.save}</Button>
        </div>
      )}
      <div className="flex flex-wrap gap-x-6 border-t border-rule pt-3">
        <Button asChild kind="quiet"><Link to="/rows" search={{ merchant: rule.merchantId }}>{l.see}</Link></Button>
        {rule.mine && <Button kind="quiet" disabled={act.isPending} onClick={() => act.mutate({ run: () => api.delete(`/rules/${rule.id}`), say: h.forgotten }, { onSuccess: done })}>{h.forget}</Button>}
      </div>
    </div>
  )
}
