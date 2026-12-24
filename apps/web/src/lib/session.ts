import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import type { MeDto, SessionStateDto, SetupStep } from '@rappen/core'
import { useToast } from '../ui/toast.tsx'
import { api } from './api.ts'
import { keepPicked, pickedNow } from './language.ts'
import { meQuery } from './queries.ts'

/** What "Not now" put off, for each person. The number counts hidden rows too, so it does not outlive the session. */
export const PUT_OFF = 'sort-again-'
/** Written when somebody logs in or out. The other windows of this browser hear it and start again as well. */
const CHANGED = 'rappen-session'
let isLeaving = false

/**
 * Loads the page again, because that is the only way to be sure: everything one person saw is gone from the memory, whatever
 * is still on its way, and the back button finds nothing either.
 */
function startAgain(to: string) {
  if (isLeaving) return
  isLeaving = true
  for (const key of Object.keys(localStorage)) if (key.startsWith(PUT_OFF)) localStorage.removeItem(key)
  location.replace(to)
}
/** The session changed hands or ended. */
export function changeSession(to: string) {
  localStorage.setItem(CHANGED, String(Date.now()))
  startAgain(to)
}
/** Screens without a login show nothing that could be left over. */
const isOutside = () => /^\/(login|join|second-step|forgot|reset)(\/|$)/.test(location.pathname)
/** The server does not know this session any more. */
export function signedOut() {
  if (!isOutside()) startAgain('/login')
}
export function followOtherWindows() {
  window.addEventListener('storage', (event) => {
    if (event.key === CHANGED && !isOutside()) startAgain('/')
  })
  // Back after a logout can bring the old page as it was, without loading it.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) location.reload()
  })
}

/** After a password or a code was right: in, or on to what is still missing. */
export function useEnter() {
  const navigate = useNavigate()
  return async (isNew = false) => {
    if (isNew) pickedNow()
    const { signedIn } = await api.get<SessionStateDto>('/auth/session')
    if (!signedIn) return navigate({ to: '/second-step' })
    await keepPicked()
    changeSession('/')
  }
}

/** Ends the session, forgets everything that was loaded, and shows what the next person needs. */
export function useLogout(to: '/login' | '/join' = '/login') {
  const toast = useToast()
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => changeSession(to),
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

/** The secret of a link to a new password. Taken out of the address at once, so that it does not stay in the history. */
let token = ''
export function takeResetToken() {
  const found = location.pathname === '/reset' ? location.hash.slice(1) : ''
  if (!found) return
  token = found
  history.replaceState(null, '', '/reset')
}
export const resetToken = () => token
