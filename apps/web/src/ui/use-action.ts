import { useMutation } from '@tanstack/react-query'
import { useRefreshLedger } from '../lib/queries.ts'
import { useToast } from './toast.tsx'

/** Do something, ask for the numbers again, say what happened. Errors are said out loud too. */
export function useAction() {
  const refresh = useRefreshLedger()
  const toast = useToast()
  return useMutation({
    mutationFn: async ({ run, say, undo }: { run: () => Promise<unknown>; say?: string; undo?: () => Promise<unknown> }) => {
      await run()
      return { say, undo }
    },
    onSuccess: async ({ say, undo }) => {
      await refresh()
      if (say) toast.say(say, undo && (() => void undo().then(refresh, toast.fail)))
    },
    onError: toast.fail,
  })
}
