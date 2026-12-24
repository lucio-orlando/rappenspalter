import { type ReactNode, useId } from 'react'
import { cx } from '../basics.tsx'

/** On a phone the keyboard would cover the list, and most people only need a tap. */
export const isTouch = () => window.matchMedia('(pointer: coarse)').matches

export interface Option {
  key: string
  /** The whole name, for people who do not see what is around it. */
  label: string
  text: string
  /** What is chosen inside it. */
  note?: string | undefined
  chosen: boolean
  /** It leads to its subcategories, and picks nothing yet. */
  opens?: boolean
  take: () => void
}

/**
 * The second click of a double one takes nothing. Quick taps on two places also count as a double one,
 * so with a finger only the pause after a new level helps. The focus stays in the search. The arrows move a mark, as in every other search.
 */
export const OptionButton = ({ option, id, active, marked, className }: { option: Option; id: string; active: boolean; marked: boolean; className?: string | undefined }) => (
  <button
    type="button" role="option" id={id} tabIndex={-1} aria-label={option.label} aria-selected={option.chosen} data-active={active} data-key={option.key} onClick={(event) => (event.detail <= 1 || isTouch()) && option.take()}
    className={cx(
      // Room above and below, so that nothing hides under the search.
      'flex min-h-12 min-w-11 scroll-mt-32 scroll-mb-4 items-center justify-between gap-1.5 rounded-sm border px-2.5 py-1.5 text-left leading-tight transition-colors duration-100',
      option.chosen ? 'border-green bg-green font-semibold text-on-green' : 'border-rule hover:border-edge hover:bg-rule/50',
      active && marked && 'outline-2 outline-offset-1 outline-ink',
      className,
    )}
  >
    {/* Only a word that is too long for its half of a phone gets a hyphen. */}
    <span className="min-w-0 break-words hyphens-auto [hyphenate-limit-chars:15_4_4]">
      {option.text}
      {option.note && <span className="block text-small font-normal">{option.note}</span>}
    </span>
    {option.opens && <svg aria-hidden viewBox="0 0 8 12" className={cx('w-2 shrink-0 fill-none stroke-2', option.chosen ? 'stroke-current' : 'stroke-quiet')}><path d="m1.500 1 5 5-5 5" /></svg>}
  </button>
)

export function Shelf({ name, children }: { name: string; children: ReactNode }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} role="presentation" className="mb-2 text-small font-medium text-quiet">{name}</p>
      <div role="presentation" className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  )
}
