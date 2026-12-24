import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import type { RowDto, TagDto } from '@rappen/core'
import { useState } from 'react'
import { api } from '../lib/api.ts'
import { rowsQuery, tagsQuery, useCategories, useRefreshLedger } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Button, cx, ErrorNote, Hero, Loading, Placeholder, ScreenTitle } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { Parts } from '../ui/parts.tsx'
import { RowDialog } from '../ui/row-dialog.tsx'
import { RowList } from '../ui/row-list.tsx'
import { SpendingTabs } from '../ui/spending-tabs.tsx'
import { useToast } from '../ui/toast.tsx'
import { useAction } from '../ui/use-action.ts'
import { TagPeriod } from './tag-period.tsx'
import { NameForm } from './tags.tsx'

export function TagScreen() {
  const { id } = useParams({ from: '/app/tags/$id' })
  const { data: tags, error, refetch } = useQuery(tagsQuery)
  const tag = tags?.find((x) => x.id === id)
  return (
    <div className="max-w-4xl">
      <SpendingTabs active="tags" />
      {error ? <ErrorNote error={error} onRetry={() => void refetch()} />
        : !tags ? <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-8 h-96" /></Loading>
        : tag ? <Tag key={tag.id} tag={tag} />
        : (
          <>
            <ScreenTitle>{t.errors['not-found']}</ScreenTitle>
            <Button asChild className="mt-6"><Link to="/tags">{t.tags.toAll}</Link></Button>
          </>
        )}
    </div>
  )
}

function Tag({ tag }: { tag: TagDto }) {
  const [open, setOpen] = useState<'add' | 'rename' | 'delete' | null>(null)
  const close = () => setOpen(null)
  const navigate = useNavigate()
  const refresh = useRefreshLedger()
  const toast = useToast()
  const act = useAction()
  const put = (name: string) => api.put(`/tags/${tag.id}`, { name })
  const rename = async (name: string) => {
    await put(name)
    await refresh()
    toast.say(t.tags.renamed, () => act.mutate({ run: () => put(tag.name), taken: t.tags.taken }))
    close()
  }
  const remove = () => act.mutate({
    // Gone from the screen first, so that it does not say that the tag is missing.
    run: async () => {
      await api.delete(`/tags/${tag.id}`)
      await navigate({ to: '/tags' })
    },
    say: t.tags.deleted(tag.name),
  })
  const add = <Button kind="primary" onClick={() => setOpen('add')}>{t.tags.add}</Button>
  return (
    <>
      <ScreenTitle className="break-words">{tag.name}</ScreenTitle>
      {tag.count === 0 || !tag.firstDate || !tag.lastDate ? (
        <div className="squares mt-8 max-w-2xl px-6 py-12 md:px-10">
          <p className="max-w-md text-lead">{t.tags.nothingYet}</p>
          <div className="mt-6">{add}</div>
        </div>
      ) : (
        <>
          <div className="mt-4"><Hero amount={tag.total} /></div>
          <p className="mt-2 text-lead text-quiet">{`${t.tags.days(tag.firstDate, tag.lastDate)}, ${t.tags.rows(tag.count)}`}</p>
          <div className="mt-6">{add}</div>
          <TagRows tag={tag} />
        </>
      )}
      <div className="mt-16 flex flex-wrap gap-x-10 border-t border-rule pt-3">
        <Button kind="quiet" onClick={() => setOpen('rename')}>{t.tags.rename}</Button>
        <Button kind="quiet" onClick={() => setOpen('delete')}>{t.common.delete}</Button>
      </div>
      <TagPeriod tag={tag} open={open === 'add'} onClose={close} />
      <Dialog open={open === 'rename'} onClose={close} title={t.tags.rename}>
        <NameForm initial={tag.name} submit={t.common.save} save={rename} />
      </Dialog>
      <Dialog open={open === 'delete'} onClose={close} title={t.tags.deleteAsk(tag.name)} lead={t.tags.deleteBody}>
        <div className="flex flex-wrap gap-3">
          <Button kind="danger" disabled={act.isPending} onClick={remove}>{t.common.delete}</Button>
          <Button onClick={close}>{t.common.cancel}</Button>
        </div>
      </Dialog>
    </>
  )
}

/** What it was made of, and the rows. A picked category keeps the tag. */
function TagRows({ tag }: { tag: TagDto }) {
  const { category } = useSearch({ from: '/app/tags/$id' })
  const { name } = useCategories()
  const [paged, setPaged] = useState({ category, page: 0 })
  const page = paged.category === category ? paged.page : 0
  const turn = (next: number) => setPaged({ category, page: next })
  const [open, setOpen] = useState<RowDto | null>(null)
  const { data, error, refetch, isPlaceholderData } = useQuery({ ...rowsQuery({ tag: tag.id, type: 'spending', category, page: page || undefined }), placeholderData: keepPreviousData })
  if (error) return <div className="mt-10"><ErrorNote error={error} onRetry={() => void refetch()} /></div>
  if (!data) return <Loading><Placeholder className="mt-10 h-64" /></Loading>
  return (
    <div className={cx('mt-10 transition-opacity', isPlaceholderData && 'opacity-60')}>
      {category && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6">
          <h2 className="text-title font-semibold tracking-tight break-words">{category === 'none' ? t.rows.unsorted : name(category)}</h2>
          <Button asChild kind="quiet"><Link to="/tags/$id" params={{ id: tag.id }}>{t.tags.allOf(tag.name)}</Link></Button>
          <p aria-live="polite" className="w-full text-quiet">{t.rows.summary(data.count, data.total, true)}</p>
        </div>
      )}
      {data.parts.length > 0 && <Parts parts={data.parts} category={category} linkTo={(c) => ({ to: '/tags/$id', params: { id: tag.id }, search: { category: c ?? 'none' } })} />}
      <div className="mt-6">
        <RowList rows={data.rows} onOpen={setOpen} without={tag.id} />
      </div>
      <div className="mt-6 flex gap-3">
        {page > 0 && <Button onClick={() => turn(page - 1)}>{t.rows.newer}</Button>}
        {data.more && <Button onClick={() => turn(page + 1)}>{t.rows.more}</Button>}
      </div>
      <RowDialog row={open} onClose={() => setOpen(null)} />
    </div>
  )
}
