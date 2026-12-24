import { type MutateOptions, useMutation } from '@tanstack/react-query'
import type { ChangedDto } from '@rappen/core'
import { api, ApiError } from '../lib/api.ts'
import { useRefreshLedger } from '../lib/queries.ts'
import { useToast } from './toast.tsx'

/** Refusals that mean the screen is behind: something is gone, taken or changed, perhaps by the partner. */
const BEHIND = new Set(['not-found', 'name-taken', 'invalid', 'balance-changed', 'too-late-to-undo'])
export const isBehind = (error: unknown) => error instanceof ApiError && BEHIND.has(error.code)

interface Action<T> {
  run: () => Promise<T>
  say?: string | ((done: T) => string)
  undo?: (done: T) => Promise<unknown>
  /** The message with the way back stays: putting this right by hand is a lot of work. */
  stays?: (done: T) => boolean
  /** What a taken name is called here. The words of the error are about categories. */
  taken?: string
}

/** Do something, ask for the numbers again, say what happened. Errors are said out loud too. */
export function useAction() {
  const refresh = useRefreshLedger()
  const toast = useToast()
  // Only when the server refused: without it, asking again would put an error in place of the screen and what was typed.
  const failed = (error: unknown, taken?: string) => {
    if (taken && error instanceof ApiError && error.code === 'name-taken') toast.warn(taken)
    else toast.fail(error)
    if (isBehind(error)) void refresh()
  }
  const action = useMutation({
    mutationFn: ({ run }: Action<unknown>) => run(),
    onSuccess: async (done, { say, undo, stays }) => {
      await refresh()
      if (say) toast.say(typeof say === 'string' ? say : say(done), undo && (() => void undo(done).then(refresh, failed)), stays?.(done))
    },
    onError: (error, { taken }) => failed(error, taken),
  })
  // What `run` gives is what the others get, so every action can have a type of its own.
  const mutate = <T,>(next: Action<T>, options?: MutateOptions<unknown, Error, Action<unknown>>) => action.mutate(next as Action<unknown>, options)
  return { ...action, mutate }
}

/** A change to rows, which the server knows how to take back. */
export const rowChange = (run: () => Promise<ChangedDto>, say: (changed: number) => string): Action<ChangedDto> => ({
  run,
  say: ({ changed }) => say(changed),
  undo: ({ undo }) => api.post('/transactions/undo', undo),
  stays: ({ changed }) => changed > 1,
})
