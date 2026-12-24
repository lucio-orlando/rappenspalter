import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { RowDto } from '@rappen/core'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useKeys } from '../../lib/use-keys.ts'
import { meQuery, monthsQuery, tagsQuery, useCategories } from '../../lib/queries.ts'
import { chfExact, dayShort, t } from '../../strings.ts'
import { Button, cx, Empty, ErrorNote, ImportFile, Loading, Money, Placeholder, shopSize, ScreenTitle } from '../../ui/basics.tsx'
import { CategoryPicker } from '../../ui/category-picker.tsx'
import { Dialog } from '../../ui/dialog.tsx'
import { Privacy } from '../../ui/row-dialog.tsx'
import { SortAgain } from '../../ui/sort-again.tsx'
import { SplitEditor } from '../../ui/split-editor.tsx'
import { TagField, Tags, useTagging } from '../../ui/tag-field.tsx'
import { type Item, useReview } from './use-review.ts'

type GroupItem = Item & { type: 'group' }
const r = t.review

export function ReviewScreen() {
  return <Reviewer />
}

/** Also a step of the check-in, which passes its own way out. */
export function Reviewer({ onDone }: { onDone?: () => void }) {
  const review = useReview()
  const [help, setHelp] = useState(false)
  useKeys({ '?': () => setHelp(true), u: () => void review.undo() })

  if (review.error && review.loading) return <ErrorNote error={review.error} onRetry={() => void review.refetch()} />
  if (review.loading) return <ReviewLoading />
  const { current } = review
  const finished = review.queue.length === 0
  return (
    <div className="max-w-5xl">
      <div className="flex min-h-11 items-center justify-between gap-4">
        <ScreenTitle className={finished ? 'sr-only' : ''}>{r.title}</ScreenTitle>
        {!finished && (
          <div className="flex items-center gap-5">
            {review.canUndo && <Button kind="quiet" onClick={() => void review.undo()}>{r.undo}</Button>}
            <span className="hidden md:block"><Button kind="quiet" onClick={() => setHelp(true)}>{r.help}</Button></span>
          </div>
        )}
      </div>
      {/* The check-in has its own way through. */}
      {!onDone && <SortAgain className="mt-3 mb-5" reload={review.reload} />}
      {finished ? (
        <End review={review} {...(onDone ? { onDone } : {})} />
      ) : (
        <>
          <Progress done={review.done} total={review.total} />
          {current?.type === 'group' && <Group key={`${current.key}|${current.group.rows.length}`} item={current} review={review} />}
          {current?.type === 'transfer' && <TransferQuestion key={current.key} item={current} review={review} />}
        </>
      )}
      <Dialog open={help} onClose={() => setHelp(false)} title={r.keysTitle}>
        <dl className="grid grid-cols-[6rem_1fr] gap-y-2">
          {r.keys.map(([key, meaning]) => (
            <div key={key} className="contents">
              <dt className="font-semibold">{key}</dt>
              <dd className="text-quiet">{meaning}</dd>
            </div>
          ))}
        </dl>
      </Dialog>
    </div>
  )
}

/** One square per row, coloured in as you go. */
function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div role="progressbar" aria-label={r.progress(done, total)} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="mt-3 flex items-center gap-4">
      {total <= 60 ? (
        <span aria-hidden className="flex flex-wrap gap-0.5">
          {Array.from({ length: total }, (_, i) => <span key={i} className={cx('size-2.5 transition-colors duration-200 md:size-3.5', i < done ? 'bg-green' : 'bg-square')} />)}
        </span>
      ) : (
        <span aria-hidden className="h-3.5 max-w-md flex-1 bg-square"><span className="block h-full bg-green transition-[width] duration-200" style={{ width: `${(done / total) * 100}%` }} /></span>
      )}
      <span aria-hidden className="text-small whitespace-nowrap text-quiet">{r.left(total - done)}</span>
    </div>
  )
}

const Key = ({ children }: { children: ReactNode }) => <kbd aria-hidden className="hidden min-w-6 rounded-sm border border-current px-1 text-center font-sans text-small leading-5 opacity-60 md:inline-block">{children}</kbd>

function Group({ item, review }: { item: GroupItem; review: ReturnType<typeof useReview> }) {
  const { group } = item
  const { name, byId, partsOf, isOffered } = useCategories()
  const { data: me } = useQuery(meQuery)
  const partner = me?.partnerName ?? ''
  const [picked, setPicked] = useState<string | null>(group.confident ? group.likely[0]! : null)
  // Up to thirteen subcategories only come when somebody asks for them: a proposal is accepted as it is.
  const [exact, setExact] = useState(false)
  const [always, setAlways] = useState(true)
  const [dialog, setDialog] = useState<'split' | 'privacy' | 'categories' | 'row' | null>(null)
  const [openRow, setOpenRow] = useState<RowDto>(group.rows[0]!)
  const [splitRow, setSplitRow] = useState<RowDto>(group.rows[0]!)
  const { data: tags } = useQuery(tagsQuery)
  const rows = review.tagged(group.rows)
  const onChange = (ids: string[], tagId: string, on: boolean) => review.setTag(group.rows, ids, tagId, on)
  const tagging = useTagging({ rows, onChange, quiet: true })
  const canHide = group.rows.every((row) => row.canHide)
  const visibility = group.rows[0]!.visibility
  // A category from the full list takes the last place, so it is visible and has a number too.
  // Of a subcategory, its main one is on the list, and the subcategory below it.
  const main = picked && (byId.get(picked)?.parentId ?? picked)
  const choices = picked && main && !group.likely.includes(picked) && !group.likely.includes(main) ? [...group.likely.slice(0, -1), main] : group.likely
  const marked = picked && choices.includes(picked) ? picked : main
  const parts = main ? partsOf(main).filter(isOffered) : []
  const acceptButton = useRef<HTMLButtonElement>(null)
  const partList = useRef<HTMLDivElement>(null)
  const rowList = useRef<HTMLUListElement>(null)
  // On a phone they would open under the bar at the bottom.
  useEffect(() => {
    if (exact) partList.current?.scrollIntoView({ block: 'nearest' })
  }, [exact])
  // The next question starts at its name, also when this one was scrolled.
  const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (top.current!.getBoundingClientRect().top < 0) top.current!.scrollIntoView()
  }, [])
  const pickPart = (id: string) => {
    setPicked(id === picked ? main! : id)
    // So that the next Enter accepts, as after the picker.
    if (id !== picked) acceptButton.current?.focus({ preventScroll: true })
  }
  // Mostly a shop is one thing. A single row can still go elsewhere.
  const several = group.rows.length > 1
  // On a phone it stands once, above the rows, when they are all on the same.
  const accounts = new Set(group.rows.map((row) => row.accountName ?? partner))
  const away = group.rows.filter((row) => review.apart.has(row.id)).length
  const allApart = away === group.rows.length
  const ready = allApart || picked !== null
  const accept = () => ready && review.accept(item, picked, always)
  const moreButton = useRef<HTMLButtonElement>(null)
  /** The marked one keeps its subcategory. What goes away with the old choice hands the focus on. */
  const choose = (id: string) => {
    const at = document.activeElement
    if (id === marked && !rowList.current?.contains(at)) return
    const stays = partsOf(byId.get(id)?.parentId ?? id).some(isOffered)
    if (partList.current?.contains(at) || (at === moreButton.current && !stays)) acceptButton.current?.focus({ preventScroll: true })
    // At once, because the button that accepts takes the focus only when there is something to accept.
    if (id !== marked) flushSync(() => setPicked(id))
    // From a row back to the answer for all of them, so that the next Enter accepts.
    if (rowList.current?.contains(at)) acceptButton.current?.focus({ preventScroll: true })
  }
  const step = (by: number) => {
    const at = marked ? choices.indexOf(marked) : by > 0 ? -1 : choices.length
    choose(choices[(at + by + choices.length) % choices.length]!)
  }
  useKeys({
    ...Object.fromEntries(choices.map((id, i) => [String(i + 1), () => choose(id)])),
    Enter: accept,
    ArrowDown: () => step(1),
    ArrowUp: () => step(-1),
    ArrowLeft: () => review.move(-1),
    ArrowRight: () => review.move(1),
    a: () => setAlways(!always),
    c: () => setDialog('categories'),
    s: () => setDialog('split'),
    p: () => setDialog('privacy'),
    t: () => tagging.spending && tagging.setOpen(true),
  })

  return (
    <div className="mt-5 animate-enter md:mt-8 md:grid md:grid-cols-2 md:gap-x-14 md:pt-2">
      <section aria-label={group.merchantName}>
        <h2 ref={top} className={cx('scroll-mt-6 font-semibold text-balance', shopSize(group.merchantName, 'text-[clamp(2.250rem,1.6rem+2.6vw,3.500rem)] leading-[1.02] tracking-[-0.03em]'))}>{group.merchantName}</h2>
        <p className="mt-2 text-lead text-quiet">{r.group(group.rows.length, group.total)}{accounts.size === 1 && <span className="md:hidden">{`, ${[...accounts][0]}`}</span>}</p>
        <ul ref={rowList} className="mt-4 max-h-[12.500rem] overflow-y-auto md:mt-5 md:max-h-72 border-t border-rule">
          {rows.map((row) => {
            const own = review.apart.get(row.id)
            const line = (
              <>
                <span className="text-quiet">{dayShort(row.date)}</span>
                <span className="min-w-0">
                  <span className="block text-small text-quiet">{row.text}</span>
                  <span className="hidden text-small text-quiet md:block">{row.accountName ?? partner}{row.visibility !== 'SHARED' && <span className="text-ink">{` (${t.privacy.mark[row.visibility]})`}</span>}</span>
                  {own && <span className="block font-semibold text-green">{name(own)}</span>}
                  {row.tags.length > 0 && (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {tags?.filter((tag) => row.tags.includes(tag.id)).map((tag) => <span key={tag.id} className="min-w-0 rounded-sm border border-edge px-1.5 text-small break-words">{tag.name}</span>)}
                    </span>
                  )}
                </span>
                <Money amount={row.amount} exact />
              </>
            )
            return (
              <li key={row.id} className="border-b border-rule">
                {several ? (
                  <button type="button" aria-haspopup="dialog" onClick={() => { setOpenRow(row); setDialog('row') }}
                    // Enter that picked something and is still held down must not open the window again.
                    onKeyDown={(event) => event.repeat && event.key === 'Enter' && event.preventDefault()}
                    className="grid min-h-11 w-full grid-cols-[4rem_1fr_auto_auto] items-start gap-x-3 py-2.5 text-left transition-colors duration-150 hover:bg-rule/50 focus-visible:-outline-offset-2">
                    {line}
                    <svg aria-hidden viewBox="0 0 8 12" className="mt-1.5 h-3 shrink-0 fill-none stroke-quiet stroke-2"><path d="m1.500 1 5 5-5 5" /></svg>
                  </button>
                ) : <div className="grid grid-cols-[4rem_1fr_auto] gap-x-3 py-2.5">{line}</div>}
              </li>
            )
          })}
        </ul>
        {several && <p role="status" className={cx('mt-2 text-small text-quiet', !away && 'max-md:hidden')}>{away ? r.apart(away) : r.apartHint}</p>}
      </section>

      <section aria-label={r.question} className="mt-5 md:mt-0">
        {/* Up here and not below the choices, where the bar would cover it on a small phone. */}
        <div className="-mt-2 flex min-h-11 items-center justify-between gap-4">
          <h3 className="font-semibold">{r.question}</h3>
          {parts.length > 0 && (
            <Button ref={moreButton} kind="quiet" className="shrink-0" aria-expanded={exact} onClick={() => setExact(!exact)}>
              {r.more}
              <svg aria-hidden viewBox="0 0 12 8" className={cx('w-3 shrink-0 fill-none stroke-current stroke-2 transition-transform duration-150', exact && 'rotate-180')}><path d="m1 1.500 5 5 5-5" /></svg>
            </Button>
          )}
        </div>
        <div role="radiogroup" aria-label={r.question} className="grid grid-cols-2 gap-2 md:grid-cols-1 md:gap-0 md:border-t md:border-rule">
          {choices.map((id, i) => {
            const active = id === marked
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => choose(id)}
                className={cx(
                  'flex min-h-14 items-center gap-3 rounded-sm border px-3 py-2 text-left leading-tight transition-colors duration-150 md:min-h-12 md:rounded-none md:border-0 md:border-b md:border-rule',
                  active ? 'border-green bg-green font-semibold text-on-green md:border-green' : 'border-edge hover:bg-rule/50',
                )}
              >
                <Key>{i + 1}</Key>
                <span className="min-w-0 break-words">{name(active ? picked : id)}</span>
              </button>
            )
          })}
        </div>
        {exact && parts.length > 0 && (
          <div ref={partList} role="group" aria-label={r.parts} className="mt-3 flex scroll-mb-8 flex-wrap gap-2 border-l-4 border-green pl-4">
            {parts.map((part) => (
              <Button key={part.id} aria-pressed={part.id === picked} className={cx('!px-3', part.id === picked && 'border-green bg-green text-on-green')} onClick={() => pickPart(part.id)}>{part.name}</Button>
            ))}
          </div>
        )}
        <Button className="mt-3 w-full !justify-start gap-3 !px-3" aria-haspopup="dialog" onClick={() => setDialog('categories')}><Key>C</Key>{r.otherLabel}</Button>
        <CategoryPicker open={dialog === 'categories'} value={picked ?? ''} onClose={() => setDialog(null)} onPick={setPicked} onCloseAutoFocus={(event) => {
          // So that the next Enter accepts, and does not open the list again.
          event.preventDefault()
          acceptButton.current?.focus()
        }} />
        {/* With a category for every single row there is nothing to remember. */}
        {!allApart && (
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 leading-tight">
            <input type="checkbox" className="size-5 shrink-0 accent-green" checked={always} onChange={(e) => setAlways(e.target.checked)} />
            <span>{r.always(group.merchantName)} <span className="block text-small text-quiet">{r.alwaysHint(group.pastRows)}</span></span>
          </label>
        )}
        {/* On a phone the way forward stays under the thumb. */}
        <div className="sticky short:static bottom-[calc(3.550rem+env(safe-area-inset-bottom))] z-10 -mx-5 mt-2 border-t border-rule bg-paper px-5 pt-3 pb-3 md:static md:mx-0 md:mt-3 md:border-0 md:p-0">
          <div className="flex gap-3">
            <Button ref={acceptButton} kind="primary" className={cx('min-h-14 flex-1 py-2 leading-tight md:min-h-12', (allApart || name(picked).length < 16) && 'text-lead md:text-body')} aria-haspopup={ready ? undefined : 'dialog'} onClick={ready ? accept : () => setDialog('categories')}>
              {allApart ? r.acceptApart : picked ? r.accept(name(picked)) : r.pick}
            </Button>
            <Button className="min-h-14 md:min-h-12" onClick={() => review.skip(item)}>{r.skip}</Button>
          </div>
        </div>
        {several && !away && <p className="mt-3 text-small text-quiet md:hidden">{r.apartHint}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-7 gap-y-1" role="group" aria-label={r.actions}>
          <Button kind="quiet" onClick={() => setDialog('split')}>{r.split}</Button>
          <Button kind="quiet" onClick={() => setDialog('privacy')}>{r.privacy}</Button>
          <Button kind="quiet" onClick={() => review.markTransfer(item)}>{r.transfer}</Button>
          <Tags tagging={tagging} lead={r.group(group.rows.length, group.total)} />
        </div>
      </section>

      <CategoryPicker open={dialog === 'row'} title={group.merchantName} lead={r.onlyRow(openRow.date, openRow.amount)} value={review.apart.get(openRow.id) ?? picked ?? ''} onClose={() => setDialog(null)}
        // The choice of the others is no choice of its own.
        onPick={(id) => review.setApart(openRow.id, id === picked ? null : id)}
        above={
          <>
            <TagField key={openRow.id} rows={review.tagged([openRow])} onChange={onChange} quiet />
            {/* The search below moves up by a part of this margin. */}
            <p className="mt-6 mb-4 text-small font-medium text-quiet">{t.row.category}</p>
            {review.apart.has(openRow.id) && <Button className="-mt-3 mb-4 w-full" onClick={() => { review.setApart(openRow.id, null); setDialog(null) }}>{r.withOthers}</Button>}
          </>
        } />
      <Dialog open={dialog === 'split'} onClose={() => setDialog(null)} title={t.split.title(group.merchantName)} lead={t.split.of(splitRow.amount)}>
        {group.rows.length > 1 && (
          <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t.row.date}>
            {group.rows.map((row) => (
              <Button key={row.id} aria-pressed={row.id === splitRow.id} className={cx('!px-3', row.id === splitRow.id && 'border-ink bg-ink text-paper')} onClick={() => setSplitRow(row)}>
                {dayShort(row.date)}, {chfExact(row.amount)}
              </Button>
            ))}
          </div>
        )}
        <SplitEditor key={splitRow.id} amount={splitRow.amount} splits={[{ amount: splitRow.amount, categoryId: picked, source: 'NONE' }]} busy={false} onCancel={() => setDialog(null)} onSave={(splits) => { setDialog(null); review.split(item, splitRow, splits) }} />
      </Dialog>
      <Dialog open={dialog === 'privacy'} onClose={() => setDialog(null)} title={t.row.privacy} lead={r.group(group.rows.length, group.total)}>
        {canHide ? (
          <>
            <Privacy value={visibility} partner={partner} onChange={(level) => void review.setVisibility(item, level)} />
            <div className="mt-6 flex justify-end"><Button kind="primary" onClick={() => setDialog(null)}>{t.common.close}</Button></div>
          </>
        ) : <p className="text-quiet">{group.rows.some((row) => row.owner === 'partner') ? t.row.theirs(partner) : t.row.shared}</p>}
      </Dialog>
    </div>
  )
}

function TransferQuestion({ item, review }: { item: Item & { type: 'transfer' }; review: ReturnType<typeof useReview> }) {
  const { row, candidates } = item.question
  const { data: me } = useQuery(meQuery)
  useKeys({
    ...Object.fromEntries(candidates.map((c, i) => [String(i + 1), () => review.answerTransfer(item, c.id)])),
    ArrowLeft: () => review.move(-1),
    ArrowRight: () => review.move(1),
  })
  const line = (x: RowDto) => (
    <span className="grid w-full grid-cols-[4rem_1fr_auto] gap-x-3 text-left">
      <span className="text-quiet">{dayShort(x.date)}</span>
      <span className="min-w-0"><span className="block font-medium">{x.accountName ?? me?.partnerName}</span><span className="block text-small break-words text-quiet">{x.text}</span></span>
      <Money amount={x.amount} exact />
    </span>
  )
  return (
    <div className="mt-8 max-w-2xl animate-enter">
      <h2 className="text-title font-semibold tracking-tight">{r.transferQuestion}</h2>
      <p className="mt-2 text-quiet">{r.transferLead(Math.abs(row.amount))}</p>
      <div className="mt-6 border-y border-ink py-3">{line(row)}</div>
      <ul>
        {candidates.map((c, i) => (
          <li key={c.id} className="border-b border-rule">
            <button type="button" className="flex min-h-14 w-full items-start gap-4 py-3 transition-colors hover:bg-green-soft" onClick={() => review.answerTransfer(item, c.id)}>
              <Key>{i + 1}</Key>
              {line(c)}
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex gap-3">
        <Button onClick={() => review.answerTransfer(item, null)}>{r.noneOfThese}</Button>
        <Button kind="quiet" onClick={() => review.skip(item)}>{r.skip}</Button>
      </div>
    </div>
  )
}

function End({ review, onDone }: { review: ReturnType<typeof useReview>; onDone?: () => void }) {
  const { data: months } = useQuery(monthsQuery)
  if (review.checking) return <p role="status" className="mt-8 animate-breathe text-title font-semibold tracking-tight">{r.checking}</p>
  const away = onDone ? (
    <Button kind="primary" onClick={onDone}>{t.checkIn.next}</Button>
  ) : (
    months?.latest && <Button kind="primary" asChild><Link to="/month/$month" params={{ month: months.latest }}>{r.endMonth(months.latest)}</Link></Button>
  )
  if (review.skippedRows > 0) {
    return (
      <Empty title={r.skippedTitle(review.skippedRows)} body={review.done ? r.endRules(review.learned) : ''}>
        {away}
        <Button onClick={review.comeBack}>{r.again}</Button>
      </Empty>
    )
  }
  if (review.done === 0) return months && !months.latest && !onDone ? <Empty title={r.empty.title} body={r.empty.first}><ImportFile /></Empty> : <Empty title={r.empty.title} body={r.empty.body}>{away}</Empty>
  return (
    <div className="animate-enter pt-2">
      <div aria-hidden className="flex max-w-2xl flex-wrap gap-1">
        {Array.from({ length: Math.min(review.done, 120) }, (_, i) => <span key={i} className="size-7 animate-fade bg-green md:size-9" style={{ animationDelay: `${i * 18}ms`, animationFillMode: 'backwards' }} />)}
      </div>
      <p role="status" className="mt-8 text-hero font-semibold tracking-[-0.045em]">{r.endTitle}</p>
      <p className="mt-4 min-h-8 text-lead text-quiet">{`${r.endBody(review.done, review.seconds ?? 0)} ${r.endRules(review.learned)}`}</p>
      <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3">
        {away}
        <Button kind="quiet" onClick={() => void review.undo()}>{r.undo}</Button>
      </div>
    </div>
  )
}

const ReviewLoading = () => (
  <Loading>
    <Placeholder className="h-9 w-32" />
    <Placeholder className="mt-5 h-3.5 w-64" />
    <div className="mt-10 grid gap-x-14 gap-y-8 md:grid-cols-2">
      <div><Placeholder className="h-14 w-4/5" /><Placeholder className="mt-4 h-7 w-1/2" /><Placeholder className="mt-6 h-32" /></div>
      <Placeholder className="h-80" />
    </div>
  </Loading>
)
