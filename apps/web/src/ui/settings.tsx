import { Link } from '@tanstack/react-router'
import { type ReactNode, useId, useState } from 'react'
import { cx } from './basics.tsx'

const Arrow = ({ className }: { className: string }) => (
  <svg aria-hidden viewBox="0 0 8 12" className={cx('w-2 shrink-0 fill-none stroke-quiet stroke-2 transition-transform duration-150', className)}><path d="m1.500 1 5 5-5 5" /></svg>
)
const Words = ({ title, note }: { title: string; note?: ReactNode }) => (
  <span className="min-w-0 flex-1 break-words">
    <span className="block font-semibold decoration-edge underline-offset-4 group-hover:underline">{title}</span>
    {note && <span className="mt-0.5 block text-quiet">{note}</span>}
  </span>
)
const LINE = 'group flex min-h-16 w-full items-center gap-6 py-3 text-left'

/** Settings below each other. Each says how it is now, and what can be done stands beside it. */
export const Settings = ({ children }: { children: ReactNode }) => <ul className="border-t border-rule">{children}</ul>

/** With its control or buttons beside it, below it on a phone. */
export const Setting = ({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) => (
  <li className="gap-x-8 border-b border-rule py-4 md:flex md:min-h-16 md:items-center md:justify-between">
    <Words title={title} note={note} />
    {children && <div className="mt-3 flex shrink-0 flex-wrap gap-x-6 gap-y-2 md:mt-0 md:justify-end">{children}</div>}
  </li>
)

/** Leads to a page of its own. */
export const SettingLink = ({ to, title, note }: { to: string; title: string; note?: ReactNode }) => (
  <li className="border-b border-rule"><Link to={to} className={LINE}><Words title={title} note={note} /><Arrow className="mr-1" /></Link></li>
)

/** Opens in its place. */
export function SettingFold({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className="border-b border-rule">
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)} className={cx(LINE, 'cursor-pointer')}><Words title={title} note={note} /><Arrow className={cx('mr-1', open ? '-rotate-90' : 'rotate-90')} /></button>
      {open && <div id={id} className="animate-enter pt-1 pb-6 md:pl-6">{children}</div>}
    </li>
  )
}
