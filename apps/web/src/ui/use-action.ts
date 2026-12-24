import { useMutation } from '@tanstack/react-query'
import { ApiError } from '../lib/api.ts'
import { useRefreshLedger } from '../lib/queries.ts'
import { useToast } from './toast.tsx'

/** Refusals that mean the screen is behind: something is gone, taken or changed, perhaps by the partner. */
const BEHIND = new Set(['not-found', 'name-taken', 'invalid', 'balance-changed', 'too-late-to-undo'])
export const isBehind = (error: unknown) => error instanceof ApiError && BEHIND.has(error.code)

interface Action {
  run: () => Promise<unknown>
  say?: string
  undo?: () => Promise<unknown>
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
  return useMutation({
    mutationFn: async ({ run, say, undo }: Action) => {
      await run()
      return { say, undo }
    },
    onSuccess: async ({ say, undo }) => {
      await refresh()
      if (say) toast.say(say, undo && (() => void undo().then(refresh, failed)))
    },
    onError: (error, { taken }) => failed(error, taken),
  })
}
