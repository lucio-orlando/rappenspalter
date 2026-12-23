import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { type AccountDto, type BatchDto, type CsvMapping, type ImportFileDto, type ImportPlanItem, type ImportResultDto, monthOf } from '@rappen/core'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.ts'
import { onDroppedFiles } from '../../lib/dropped-files.ts'
import { accountsQuery, importsQuery, monthsQuery, useRefreshLedger } from '../../lib/queries.ts'
import { t } from '../../strings.ts'
import { Button, Choice, cx, ErrorNote, Field, Input, messageFor, ScreenTitle, Section, Select } from '../../ui/basics.tsx'
import { Dialog } from '../../ui/dialog.tsx'
import { useToast } from '../../ui/toast.tsx'
import { MappingEditor } from './mapping-editor.tsx'

interface Item {
  file: File
  content: ArrayBuffer
  plan: ImportPlanItem
}

const send = (items: Item[], commit: boolean) => {
  const form = new FormData()
  items.forEach((item) => form.append('files', item.file, item.file.name))
  form.append('plan', JSON.stringify(items.map((i) => i.plan)))
  return api.post<ImportResultDto>(commit ? '/imports' : '/imports/preview', form)
}

export function ImportScreen() {
  const { data: batches } = useQuery(importsQuery)
  return (
    <div className="max-w-4xl">
      <ScreenTitle>{t.import.title}</ScreenTitle>
      <Importer />
      {batches && batches.length > 0 && <History batches={batches} />}
    </div>
  )
}

/** From files to a summary. Also used inside the check-in, which brings its own way on. */
export function Importer({ onDone }: { onDone?: () => void }) {
  const [items, setItems] = useState<Item[]>([])
  const [preview, setPreview] = useState<ImportResultDto | null>(null)
  const [result, setResult] = useState<ImportResultDto | null>(null)
  const refresh = useRefreshLedger()
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef(0)

  const look = useMutation({ mutationFn: (next: Item[]) => send(next, false) })
  const { mutateAsync } = look
  const update = useCallback(
    async (next: Item[]) => {
      setItems(next)
      setResult(null)
      if (next.length === 0) return setPreview(null)
      const turn = ++latest.current
      const answer = await mutateAsync(next).catch(() => null)
      if (turn === latest.current) setPreview(answer)
    },
    [mutateAsync],
  )
  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      const added = await Promise.all(files.map(async (file) => ({ file, content: await file.arrayBuffer(), plan: { accountId: null, mapping: null } })))
      await update([...(result ? [] : items), ...added])
    },
    [items, result, update],
  )
  useEffect(() => onDroppedFiles((files) => void addFiles(files)), [addFiles])

  const commit = useMutation({
    mutationFn: () => send(items, true),
    onSuccess: async (done) => {
      setResult(done)
      setItems([])
      setPreview(null)
      await refresh()
    },
  })

  if (result) return <Done result={result} {...(onDone ? { onDone } : {})} onAgain={() => setResult(null)} />
  const pick = () => input.current?.click()
  // A file with several statements answers with several entries; they follow the order of the files.
  const entries = preview ? matchEntries(items, preview.files) : items.map((item, index) => ({ item, index, file: null }))
  const open = preview?.files.some((f) => f.status === 'needs-account' || f.status === 'needs-mapping')
  const ready = preview !== null && preview.files.length > 0 && preview.files.every((f) => f.status === 'ready')
  return (
    <div>
      <input ref={input} type="file" multiple accept=".xml,.csv,.txt,text/csv,text/xml,application/xml" className="hidden" data-testid="files" onChange={(e) => { void addFiles([...(e.target.files ?? [])]); e.target.value = '' }} />
      {items.length === 0 ? (
        <div className="squares mt-6 px-6 py-12 md:px-12 md:py-20">
          <p className="max-w-lg text-title font-semibold tracking-tight"><span className="hidden md:pointer-fine:inline">{t.import.lead}</span><span className="md:pointer-fine:hidden">{t.import.leadTouch}</span></p>
          <p className="mt-3 max-w-md text-quiet">{t.import.formats}</p>
          <Button kind="primary" className="mt-7" onClick={pick}>{t.import.choose}</Button>
        </div>
      ) : (
        <>
          <ul className="mt-6 border-t border-rule">
            {entries.map(({ item, index, file }, i) => (
              <li key={i} className="border-b border-rule py-5">
                <FileEntry
                  item={item}
                  file={file}
                  onRemove={() => void update(items.filter((_, n) => n !== index))}
                  onPlan={(plan) => void update(items.map((it, n) => (n === index ? { ...it, plan: { ...it.plan, ...plan } } : it)))}
                />
              </li>
            ))}
          </ul>
          <Button kind="quiet" className="mt-2" onClick={pick}>{t.import.another}</Button>
          {look.isError && <div className="mt-6"><ErrorNote error={look.error} onRetry={() => void update(items)} /></div>}
          {preview && ready && <Preview preview={preview} busy={commit.isPending || look.isPending} onImport={() => commit.mutate()} {...(onDone ? { onDone } : {})} />}
          {open && <p className="mt-6 text-quiet">{t.import.waiting}</p>}
          {commit.isError && <p role="alert" className="mt-4 text-red">{messageFor(commit.error)}</p>}
        </>
      )}
    </div>
  )
}

function matchEntries(items: Item[], files: ImportFileDto[]) {
  let index = -1
  let previous = ''
  return files.map((file) => {
    // Same name again means: next statement of the same file, unless the next file really has that name.
    if (file.fileName !== previous || items[index + 1]?.file.name === file.fileName) index = Math.min(index + 1, items.length - 1)
    previous = file.fileName
    return { item: items[index]!, index, file }
  })
}

function FileEntry({ item, file, onRemove, onPlan }: { item: Item; file: ImportFileDto | null; onRemove: () => void; onPlan: (plan: Partial<ImportPlanItem>) => void }) {
  const { data: accounts } = useQuery(accountsQuery)
  const [editing, setEditing] = useState(false)
  const account = accounts?.find((a) => a.id === file?.accountId)
  const useMapping = (mapping: CsvMapping) => {
    setEditing(false)
    onPlan({ mapping, accountId: file?.accountId ?? null })
  }
  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-semibold">{item.file.name}</h2>
          <div className="min-h-6 text-quiet">
            {file === null && <span role="status" className="animate-breathe">{t.import.reading}</span>}
            {file?.status === 'ready' && (
              <>
                <p><span className="text-ink">{account?.name}</span>{file.firstDate && `, ${t.import.period(file.firstDate, file.lastDate!)}`}</p>
                <p>{t.import.fileReady(file.counts.rows, file.counts.fresh)}{file.seenBefore && ` ${t.import.seen}`}</p>
                {file.counts.skipped > 0 && <p className="text-small">{t.import.skipped(file.counts.skipped)}</p>}
                {file.foreign > 0 && <p className="text-small text-ochre">{t.import.foreign(file.foreign)}</p>}
              </>
            )}
            {file?.status === 'problem' && <p role="alert" className="max-w-xl text-red">{t.import.problems[file.problem]}</p>}
          </div>
        </div>
        <button type="button" onClick={onRemove} aria-label={t.import.removeFile(item.file.name)} className="-mt-2 -mr-3 grid size-11 shrink-0 place-items-center text-quiet hover:text-ink">
          <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 stroke-current stroke-2"><path d="m2 2 12 12M14 2 2 14" /></svg>
        </button>
      </div>
      {file?.format === 'csv' && file.accountId && (file.status === 'ready' || (file.status === 'problem' && file.problem === 'no-rows')) && !editing && (
        <Button kind="quiet" onClick={() => setEditing(true)}>{t.mapping.change}</Button>
      )}
      {file && accounts && (file.status === 'needs-account' || (file.status === 'problem' && file.problem === 'iban-mismatch')) && <AccountQuestion iban={file.iban} accounts={accounts} onPick={(accountId) => onPlan({ accountId })} />}
      {file && (file.status === 'needs-mapping' || editing) && <MappingEditor content={item.content} isCard={account?.kind === 'CARD'} onUse={useMapping} />}
    </div>
  )
}

function AccountQuestion({ iban, accounts, onPick }: { iban: string | null; accounts: AccountDto[]; onPick: (id: string) => void }) {
  const refresh = useRefreshLedger()
  // An account with another IBAN cannot be the one.
  const possible = accounts.filter((a) => !iban || !a.iban)
  // With nothing to choose from, the only answer is a new account.
  const [adding, setAdding] = useState(possible.length === 0)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AccountDto['kind']>('BANK')
  const [owner, setOwner] = useState<'me' | 'both'>('me')
  const create = useMutation({
    mutationFn: () => api.post<AccountDto>('/accounts', { name, kind, owner, iban }),
    onSuccess: async (account) => {
      await refresh()
      onPick(account.id)
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    create.mutate()
  }
  return (
    <div className="mt-4 animate-enter border-l-4 border-ochre-mark pl-4 md:pl-6">
      <h3 className="text-lead font-semibold tracking-tight">{t.import.whichAccount}</h3>
      {iban && <p className="text-quiet">{iban.replace(/(.{4})/g, '$1 ')}</p>}
      <div className="mt-3 flex flex-wrap gap-3">
        {possible.map((a) => <Button key={a.id} onClick={() => onPick(a.id)}>{a.name}</Button>)}
        {possible.length > 0 && <Button kind="quiet" aria-expanded={adding} onClick={() => setAdding(!adding)}>{t.import.newAccount}</Button>}
      </div>
      {adding && (
        <form onSubmit={submit} className="mt-5 grid max-w-md gap-4">
          <Field label={t.import.accountName}>{(id) => <Input id={id} required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label={t.import.accountKind}>{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value as AccountDto['kind'])}>{Object.entries(t.import.kinds).map(([k, text]) => <option key={k} value={k}>{text}</option>)}</Select>}</Field>
          <Choice label={t.import.accountOwner} value={owner} onChange={setOwner} options={[['me', t.import.owners.me], ['both', t.import.owners.both]]} />
          {create.isError && <p role="alert" className="text-red">{t.import.accountExists}</p>}
          <Button type="submit" kind="primary" className="justify-self-start" disabled={create.isPending}>{t.import.createAccount}</Button>
        </form>
      )}
    </div>
  )
}

const COUNTS = ['fresh', 'known', 'sorted', 'transfers', 'review'] as const

function Preview({ preview, busy, onImport, onDone }: { preview: ImportResultDto; busy: boolean; onImport: () => void; onDone?: () => void }) {
  const { total } = preview
  const nothing = total.fresh === 0
  return (
    <section aria-label={t.import.preview} className="mt-10 animate-enter">
      {nothing ? <p className="text-title font-semibold tracking-tight">{t.import.nothing}</p> : (
        <dl className="max-w-xl">
          {COUNTS.filter((key) => key === 'fresh' || total[key] > 0).map((key) => (
            <div key={key} className={cx('grid grid-cols-[3rem_1fr] md:grid-cols-[4.500rem_1fr] items-baseline gap-4', key === 'fresh' ? 'mb-3 border-b border-ink pb-2 text-title font-semibold tracking-tight' : 'py-1', key === 'review' && 'text-ochre')}>
              <dd className="order-first text-right font-semibold tabular-nums">{total[key]}</dd>
              <dt>{t.import.counts[key]![total[key] === 1 ? 0 : 1]}</dt>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-6">
        {!nothing ? <Button kind="primary" disabled={busy} onClick={onImport}>{t.import.button(total.fresh)}</Button> : onDone ? <Button kind="primary" onClick={onDone}>{t.checkIn.next}</Button> : <Button asChild><Link to="/">{t.import.nothingAction}</Link></Button>}
      </div>
    </section>
  )
}

function Done({ result, onDone, onAgain }: { result: ImportResultDto; onDone?: () => void; onAgain: () => void }) {
  const refresh = useRefreshLedger()
  const toast = useToast()
  const { data: months } = useQuery(monthsQuery)
  const { fresh, sorted, transfers, review } = result.total
  const undo = useMutation({
    mutationFn: async () => {
      // Newest first, so that rows disappear in the opposite order they came in.
      for (const file of [...result.files].reverse()) if (file.status === 'ready' && file.batchId) await api.delete(`/imports/${file.batchId}`)
    },
    onSuccess: async () => {
      await refresh()
      toast.say(t.import.undone)
      onAgain()
    },
    onError: toast.fail,
  })
  const last = result.files.flatMap((f) => (f.status === 'ready' && f.lastDate ? [monthOf(f.lastDate)] : [])).sort().at(-1)
  const month = last && months?.months.some((m) => m.month === last) ? last : months?.latest
  return (
    <div className="squares mt-6 animate-enter px-6 py-12 md:px-12 md:py-16">
      <p role="status" className="text-title font-semibold tracking-tight">{t.import.done(fresh)}</p>
      <p className="mt-2 text-quiet">{t.import.doneSorted(sorted, transfers)} {review === 0 && t.import.allSorted}</p>
      <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        {onDone ? <Button kind="primary" onClick={onDone}>{t.checkIn.next}</Button> : review > 0 ? <Button kind="primary" asChild><Link to="/review">{t.import.toReview(review)}</Link></Button> : month && <Button kind="primary" asChild><Link to="/month/$month" params={{ month }}>{t.import.toMonth(month)}</Link></Button>}
        <Button kind="quiet" disabled={undo.isPending} onClick={() => undo.mutate()}>{t.import.undo}</Button>
      </div>
    </div>
  )
}

function History({ batches }: { batches: BatchDto[] }) {
  const [asking, setAsking] = useState<BatchDto | null>(null)
  const refresh = useRefreshLedger()
  const toast = useToast()
  const undo = useMutation({
    mutationFn: (batch: BatchDto) => api.delete(`/imports/${batch.id}`),
    onSuccess: async () => {
      setAsking(null)
      await refresh()
      toast.say(t.import.undone)
    },
    onError: toast.fail,
  })
  return (
    <Section title={t.import.history} className="!mt-16">
      <ul className="border-t border-rule">
        {batches.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-4 border-b border-rule py-2">
            <div className={cx('min-w-0', b.undone && 'text-quiet')}>
              <p className="font-medium">{b.fileName}</p>
              <p className="text-small text-quiet">{t.import.historyRow(b.counts.fresh, b.accountName)}{b.firstDate && `, ${t.import.period(b.firstDate, b.lastDate!)}`}</p>
            </div>
            {b.undone ? <span className="shrink-0 text-small text-quiet">{t.import.wasUndone}</span> : b.counts.fresh > 0 && <Button kind="quiet" className="shrink-0" aria-label={t.import.undoOne(b.fileName)} onClick={() => setAsking(b)}>{t.common.undo}</Button>}
          </li>
        ))}
      </ul>
      <Dialog open={asking !== null} onClose={() => setAsking(null)} title={t.import.confirmTitle} lead={asking && t.import.confirmBody(asking.counts.fresh)}>
        <div className="flex justify-end gap-3">
          <Button onClick={() => setAsking(null)}>{t.common.cancel}</Button>
          <Button kind="danger" disabled={undo.isPending} onClick={() => asking && undo.mutate(asking)}>{t.import.confirm}</Button>
        </div>
      </Dialog>
    </Section>
  )
}
