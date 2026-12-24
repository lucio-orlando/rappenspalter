import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { t } from '../strings.ts'
import { cx, messageFor } from './basics.tsx'

interface Toast {
  id: number
  text: string
  undo?: (() => void) | undefined
  isError?: boolean
  /** Stays until the next message or page. For changes to many rows, which are hard to put right by hand. */
  stays?: boolean | undefined
}
interface ToastApi {
  say: (text: string, undo?: () => void, stays?: boolean) => void
  fail: (error: unknown) => void
  /** Something went wrong, in words that are more exact than those of the error. */
  warn: (text: string) => void
  /** Another page: what stayed until now goes. */
  leave: () => void
}
const Context = createContext<ToastApi>({ say: () => {}, fail: () => {}, warn: () => {}, leave: () => {} })
export const useToast = () => useContext(Context)

const SECONDS = 8

/** One message at a time, at the bottom, with the way back next to it. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const show = useCallback((next: Omit<Toast, 'id'>) => setToast((old) => ({ ...next, id: (old?.id ?? 0) + 1 })), [])
  const value = useMemo<ToastApi>(
    () => ({ say: (text, undo, stays) => show({ text, undo, stays }), fail: (error) => show({ text: messageFor(error), isError: true }), warn: (text) => show({ text, isError: true }), leave: () => setToast((old) => (old?.stays ? null : old)) }),
    [show],
  )
  useEffect(() => {
    if (!toast || toast.stays) return
    const timer = setTimeout(() => setToast(null), SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [toast])
  return (
    <Context value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(4.750rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 lg:bottom-6">
        {toast && (
          <div key={toast.id} className={cx('pointer-events-auto flex min-h-12 max-w-lg animate-enter items-center gap-4 rounded-sm px-4 shadow-lift', toast.isError ? 'bg-red text-paper' : 'bg-ink text-paper')}>
            <span className="py-2">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                className="min-h-11 min-w-11 shrink-0 font-semibold underline underline-offset-4 focus-visible:outline-paper"
                onClick={() => {
                  toast.undo!()
                  setToast(null)
                }}
              >
                {t.common.undo}
              </button>
            )}
            {toast.stays && (
              <button type="button" aria-label={t.common.close} className="-mr-3 grid size-11 shrink-0 place-items-center focus-visible:outline-paper" onClick={() => setToast(null)}>
                <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 stroke-current stroke-2"><path d="m2 2 12 12M14 2 2 14" /></svg>
              </button>
            )}
          </div>
        )}
      </div>
    </Context>
  )
}
