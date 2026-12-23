import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { t } from '../strings.ts'
import { cx, messageFor } from './basics.tsx'

interface Toast {
  id: number
  text: string
  undo?: (() => void) | undefined
  isError?: boolean
}
interface ToastApi {
  say: (text: string, undo?: () => void) => void
  fail: (error: unknown) => void
  /** Something went wrong, in words that are more exact than those of the error. */
  warn: (text: string) => void
}
const Context = createContext<ToastApi>({ say: () => {}, fail: () => {}, warn: () => {} })
export const useToast = () => useContext(Context)

const SECONDS = 8

/** One message at a time, at the bottom, with the way back next to it. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const show = useCallback((next: Omit<Toast, 'id'>) => setToast((old) => ({ ...next, id: (old?.id ?? 0) + 1 })), [])
  const value = useMemo<ToastApi>(
    () => ({ say: (text, undo) => show({ text, undo }), fail: (error) => show({ text: messageFor(error), isError: true }), warn: (text) => show({ text, isError: true }) }),
    [show],
  )
  useEffect(() => {
    if (!toast) return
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
          </div>
        )}
      </div>
    </Context>
  )
}
