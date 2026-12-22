import { useSyncExternalStore } from 'react'

/** Files dropped on any screen wait here until the import picks them up. */
let waiting: File[] = []
const listeners = new Set<() => void>()

export function handOver(files: File[]) {
  waiting = files
  listeners.forEach((listener) => listener())
}
/** Gives waiting files to the listener, and every later drop too. */
export function onDroppedFiles(listener: (files: File[]) => void) {
  const take = () => {
    if (!listeners.has(take) || waiting.length === 0) return
    const files = waiting
    handOver([])
    listener(files)
  }
  listeners.add(take)
  queueMicrotask(take)
  return () => void listeners.delete(take)
}
export function useDroppedFiles(): File[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => waiting,
  )
}
