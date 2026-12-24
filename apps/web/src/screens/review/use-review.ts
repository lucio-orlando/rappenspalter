import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChangedDto, ReviewDto, ReviewGroupDto, RowDto, TransferQuestionDto, Visibility } from '@rappen/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api.ts'
import { reviewQuery } from '../../lib/queries.ts'
import { useToast } from '../../ui/toast.tsx'

export type Item = { type: 'group'; key: string; group: ReviewGroupDto } | { type: 'transfer'; key: string; question: TransferQuestionDto }

const toItems = (data: ReviewDto): Item[] => [
  ...data.groups.map((group) => ({ type: 'group' as const, key: group.key, group })),
  ...data.transfers.map((question) => ({ type: 'transfer' as const, key: question.row.id, question })),
]
const size = (item: Item) => (item.type === 'group' ? item.group.rows.length : 1)
const sizeOf = (items: Item[]) => items.reduce((n, i) => n + size(i), 0)

interface Step {
  item: Item
  /** Settles when the server has it. Undo waits for that. */
  saved: Promise<(() => Promise<void>) | null>
  learned: boolean
}

/**
 * The queue is worked through locally and saved in the background, in order. Nothing waits
 * for the server, and if saving fails the group simply comes back.
 */
export function useReview() {
  const client = useQueryClient()
  const toast = useToast()
  const { data, error, refetch, isFetchedAfterMount } = useQuery({ ...reviewQuery, staleTime: 0, refetchOnWindowFocus: false, refetchOnMount: 'always' })
  const [queue, setQueue] = useState<Item[] | null>(null)
  const [position, setPosition] = useState(0)
  const [steps, setSteps] = useState<Step[]>([])
  const [done, setDone] = useState(0)
  const [skipped, setSkipped] = useState<Item[]>([])
  const [started] = useState(() => Date.now())
  const [seconds, setSeconds] = useState<number | null>(null)
  /** Rows that go somewhere else than the rest of their group. Kept here, so that Later and Undo bring them back. */
  const [apart, setApart] = useState<ReadonlyMap<string, string>>(new Map())
  /** The tags that were changed here, by row. */
  const [tags, setTags] = useState<ReadonlyMap<string, string[]>>(new Map())
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const checking = useRef(false)
  const putOff = useRef(skipped)
  useEffect(() => {
    putOff.current = skipped
  })

  const changed = useCallback(() => client.invalidateQueries({ queryKey: ['ledger'], refetchType: 'none' }), [client])

  // What is still known from the last visit has questions that were answered since.
  if (queue === null && data && isFetchedAfterMount) setQueue(toItems(data))

  // At the end, ask once more: a decision about a transfer can leave a new question behind.
  const empty = queue !== null && queue.length === 0
  useEffect(() => {
    if (!empty || steps.length === 0 || seconds !== null || checking.current) return
    checking.current = true
    void line.current.then(async () => {
      const { data: fresh } = await refetch()
      checking.current = false
      const later = new Set(skipped.map((s) => s.key))
      const more = fresh ? toItems(fresh).filter((i) => !later.has(i.key)) : []
      if (more.length) {
        setQueue(more)
        setPosition(0)
      } else setSeconds(Math.round((Date.now() - started) / 1000))
    })
  }, [empty, steps.length, seconds, refetch, skipped, started])

  const finish = (item: Item, learned: boolean, save: () => Promise<() => Promise<void>>) => {
    const at = queue!.findIndex((i) => i.key === item.key)
    const rest = queue!.filter((i) => i.key !== item.key)
    setQueue(rest)
    setPosition(Math.min(at, Math.max(0, rest.length - 1)))
    setDone((n) => n + size(item))
    const saved = line.current.then(save).then(
      (undo) => {
        void changed()
        return undo
      },
      (failure: unknown) => {
        toast.fail(failure)
        putBack(item)
        setSteps((all) => all.filter((s) => s.item.key !== item.key))
        return null
      },
    )
    line.current = saved
    setSteps((all) => [...all, { item, saved, learned }])
  }
  const putBack = (item: Item) => {
    setQueue((all) => [item, ...(all ?? []).filter((i) => i.key !== item.key)])
    setPosition(0)
    setDone((n) => n - size(item))
    setSeconds(null)
  }
  const undoable = (send: () => Promise<ChangedDto>) => async () => {
    const { undo } = await send()
    return () => api.post('/transactions/undo', undo)
  }

  return {
    error,
    refetch,
    loading: queue === null,
    queue: queue ?? [],
    current: queue?.[position] ?? null,
    position,
    move: (by: number) => setPosition((p) => Math.max(0, Math.min((queue?.length ?? 1) - 1, p + by))),
    done,
    total: done + sizeOf(queue ?? []) + sizeOf(skipped),
    learned: steps.filter((s) => s.learned).length,
    skippedRows: sizeOf(skipped),
    /** Null until the last question is answered and the server agrees. */
    seconds,
    canUndo: steps.length > 0,
    /** Every question is answered, and the server is asked whether that left a new one. */
    checking: empty && steps.length > 0 && seconds === null,

    /** The rows with the tags they have by now. */
    tagged: (rows: RowDto[]) => rows.map((row) => ({ ...row, tags: tags.get(row.id) ?? row.tags })),
    setTag: (rows: RowDto[], ids: string[], tagId: string, on: boolean) =>
      setTags((all) => {
        const next = new Map(all)
        for (const { id, tags: before } of rows) if (ids.includes(id)) next.set(id, [...(all.get(id) ?? before).filter((x) => x !== tagId), ...(on ? [tagId] : [])])
        return next
      }),
    apart,
    /** Null goes with the others again. */
    setApart: (rowId: string, categoryId: string | null) =>
      setApart((all) => {
        const next = new Map(all)
        if (categoryId) next.set(rowId, categoryId)
        else next.delete(rowId)
        return next
      }),
    /** Null when every row has a category of its own: then there is nothing to remember for the shop. */
    accept: (item: Item & { type: 'group' }, categoryId: string | null, always: boolean) => {
      const own = item.group.rows.flatMap(({ id }) => (apart.has(id) ? [{ id, categoryId: apart.get(id)! }] : []))
      const rest = item.group.rows.filter(({ id }) => !apart.has(id)).map(({ id }) => id)
      const [first, ...others] = own
      const learned = always && rest.length > 0 && item.group.merchantId !== null
      const command = rest.length ? { ids: rest, categoryId, apart: own } : { ids: [first!.id], categoryId: first!.categoryId, apart: others }
      finish(item, learned, undoable(() => api.post<ChangedDto>('/transactions/category', { ...command, scope: learned ? 'always' : 'one' })))
    },
    split: (item: Item & { type: 'group' }, row: RowDto, splits: { amount: number; categoryId: string }[]) => {
      const rest = item.group.rows.filter((r) => r.id !== row.id)
      const only: Item = { ...item, key: `${item.key}|${row.id}`, group: { ...item.group, rows: [row], total: row.amount } }
      finish(rest.length ? only : item, false, undoable(() => api.put<ChangedDto>(`/transactions/${row.id}/splits`, splits)))
      // The other rows of the group stay where they are.
      if (rest.length) {
        setQueue((all) => all!.map((i) => (i.key === item.key && i.type === 'group' ? { ...i, group: { ...i.group, rows: rest, total: rest.reduce((n, r) => n + r.amount, 0) } } : i)))
        setPosition(position)
      }
    },
    markTransfer: (item: Item & { type: 'group' }) => {
      const ids = item.group.rows.map((r) => r.id)
      finish(item, false, async () => {
        await api.post('/transactions/transfer', { ids })
        return () => api.post('/transactions/not-transfer', { ids, askAgain: true })
      })
    },
    answerTransfer: (item: Item & { type: 'transfer' }, peerId: string | null) => {
      const { row } = item.question
      finish(item, false, async () => {
        await (peerId ? api.post(`/transactions/${row.id}/peer`, { peerId }) : api.post('/transactions/not-transfer', { ids: [row.id] }))
        return () => api.post('/transactions/not-transfer', { ids: [row.id], askAgain: true })
      })
    },
    setVisibility: async (item: Item & { type: 'group' }, visibility: Visibility) => {
      const update = (level: (row: RowDto) => Visibility) =>
        setQueue((all) => all!.map((i) => (i.key === item.key && i.type === 'group' ? { ...i, group: { ...i.group, rows: i.group.rows.map((r) => ({ ...r, visibility: level(r) })) } } : i)))
      const before = new Map(item.group.rows.map((r) => [r.id, r.visibility]))
      update(() => visibility)
      try {
        await line.current
        await api.post<ChangedDto>('/transactions/visibility', { ids: item.group.rows.map((r) => r.id), visibility })
        void changed()
      } catch (failure) {
        update((r) => before.get(r.id)!)
        toast.fail(failure)
      }
    },
    undo: async () => {
      const last = steps.at(-1)
      if (!last) return
      setSteps((all) => all.slice(0, -1))
      putBack(last.item)
      // Joins the line right away, so a quick new answer for the same rows is saved after this.
      const undone = line.current.then(async () => {
        const back = await last.saved
        if (back) await back().then(changed)
      })
      line.current = undone.catch(toast.fail)
      await line.current
    },
    skip: (item: Item) => {
      setQueue((all) => all!.filter((i) => i.key !== item.key))
      setPosition((p) => Math.min(p, Math.max(0, queue!.length - 2)))
      setSkipped((all) => [...all, item])
    },
    /** Many rows were sorted at once: only the questions that are left. What was put off stays put off. */
    reload: async () => {
      await line.current
      const { data: fresh } = await refetch()
      if (!fresh) return
      const later = new Set(putOff.current.map((i) => i.key))
      const items = toItems(fresh)
      setQueue(items.filter((i) => !later.has(i.key)))
      setSkipped(items.filter((i) => later.has(i.key)))
      setPosition(0)
      setSeconds(null)
    },
    comeBack: () => {
      setQueue(skipped)
      setSkipped([])
      setPosition(0)
      setSeconds(null)
    },
  }
}
