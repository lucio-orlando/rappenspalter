import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

/** The width a chart really has. Its height is known from the start, so nothing jumps. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver(() => setWidth(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

const phone = matchMedia('(max-width: 47.99rem)')
const watch = (changed: () => void) => {
  phone.addEventListener('change', changed)
  return () => phone.removeEventListener('change', changed)
}
/** Squares are small on a phone, so a picture may stack more of them. */
export const useRows = (rows: number) => (useSyncExternalStore(watch, () => phone.matches) ? Math.round(rows * 1.7) : rows)
