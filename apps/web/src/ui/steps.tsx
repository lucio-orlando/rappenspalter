import type { ReactNode } from 'react'
import { cx } from './basics.tsx'

/** One square for each step. `at` is behind the last one when everything is done. */
export function Steps({ names, at, spoken, hint }: { names: readonly string[]; at: number; spoken: string | null; hint?: boolean }) {
  return (
    <div className="mt-4 md:mt-6">
      {spoken && <p className="sr-only" role="status">{spoken}</p>}
      <ol aria-hidden className="grid auto-cols-fr grid-flow-col gap-1">
        {names.map((name, i) => (
          <li key={name} className={cx('text-small', i === at ? 'font-bold' : 'text-quiet')}>
            <span className={cx('mb-1.5 block h-2 transition-colors duration-200', i < at ? 'bg-green' : i === at ? 'bg-ink' : 'bg-square')} />
            <span className={cx(hint && 'hidden md:inline')}>{name}</span>
          </li>
        ))}
      </ol>
      {/* Too many names for a phone: there the current one is enough. */}
      {hint && spoken && <p aria-hidden className="text-small font-bold md:hidden">{spoken}</p>}
    </div>
  )
}

export const StepActions = ({ children }: { children: ReactNode }) => <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">{children}</div>
