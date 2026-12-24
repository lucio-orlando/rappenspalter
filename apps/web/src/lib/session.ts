import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { MeDto, SetupStep } from '@rappen/core'
import { useToast } from '../ui/toast.tsx'
import { api } from './api.ts'
import { meQuery } from './queries.ts'

/** What "Not now" put off, for each person. The number counts hidden rows too, so it does not outlive the session. */
export const PUT_OFF = 'sort-again-'
/** Nothing of what one person saw is left for the next. */
export function forget(client: QueryClient) {
  client.clear()
  for (const key of Object.keys(localStorage)) if (key.startsWith(PUT_OFF)) localStorage.removeItem(key)
}

/** Ends the session, forgets everything that was loaded, and shows what the next person needs. */
export function useLogout(to: '/login' | '/join' = '/login') {
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: async () => {
      // Leave first: a screen that is still open would ask again for what is being forgotten.
      await navigate({ to })
      forget(client)
    },
    onError: toast.fail,
  })
}

/** Where this person is in the setup. Kept on the server, so closing the window loses nothing. */
export function useSetupStep() {
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  return useMutation({
    mutationFn: (step: SetupStep | null) => api.put('/setup/step', { step }),
    onSuccess: async (_, step) => {
      client.setQueryData(meQuery.queryKey, (me: MeDto | undefined) => me && { ...me, setup: step })
      window.scrollTo(0, 0)
      await navigate({ to: step ? '/setup' : '/' })
    },
    onError: toast.fail,
  })
}

/** A code that goes from one person to the next at the same computer. Only in memory, never in the address. */
const CARRIED = 'code'
let code = sessionStorage.getItem(CARRIED) ?? ''
sessionStorage.removeItem(CARRIED)
/** Choosing a language loads the page again. The code waits outside the memory for just that moment. */
export const carryCode = (typed: string) => sessionStorage.setItem(CARRIED, typed)
export const passCode = (next: string) => void (code = next)
export const passedCode = () => code
