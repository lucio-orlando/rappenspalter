import { type ReactNode, useState } from 'react'
import { useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { CONTROL, cx } from './basics.tsx'
import { isTouch } from './category-picker/option.tsx'
import { Picker, type PickerProps } from './category-picker/picker.tsx'
import { Dialog } from './dialog.tsx'

/** Looks like the other fields, says what is chosen, and opens the picker. */
export function CategoryField({ id, label, describedBy, ...picker }: PickerProps & { id?: string; label: string; describedBy?: string | undefined }) {
  const { name, byId } = useCategories()
  const [open, setOpen] = useState(false)
  const filter = picker.purpose === 'filter'
  const chosen = byId.has(picker.value) ? name(picker.value) : filter ? (picker.value === 'none' ? t.rows.unsorted : t.rows.allCategories) : null
  const text = chosen ?? t.picker.title
  return (
    <>
      <button type="button" id={id} aria-label={`${label}: ${text}`} aria-describedby={describedBy} aria-haspopup="dialog" onClick={() => setOpen(true)}
        // Enter that picked something and is still held down must not open the window again.
        onKeyDown={(event) => event.repeat && event.key === 'Enter' && event.preventDefault()}
        className={cx(CONTROL, 'flex items-center justify-between gap-3 py-1.5 text-left leading-tight')}>
        <span className={cx('min-w-0 break-words', !chosen && 'text-quiet')}>{text}</span>
        <svg aria-hidden viewBox="0 0 12 8" className="w-3 shrink-0 fill-none stroke-quiet stroke-2"><path d="m1 1.500 5 5 5-5" /></svg>
      </button>
      <CategoryPicker {...picker} open={open} onClose={() => setOpen(false)} />
    </>
  )
}

/** The second click of a double one, when the first has closed the window, must not fall on what was below it. */
function dropSecondClick() {
  const drop = (event: MouseEvent) => {
    if (event.detail < 2) return
    event.preventDefault()
    event.stopPropagation()
  }
  document.addEventListener('click', drop, true)
  setTimeout(() => document.removeEventListener('click', drop, true), 500)
}

export function CategoryPicker({ open, onClose, onPick, onCloseAutoFocus, title = t.picker.title, lead, above, ...props }: PickerProps & { open: boolean; onClose: () => void; onCloseAutoFocus?: (event: Event) => void; title?: string; lead?: string; above?: ReactNode }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} lead={lead} tall {...(onCloseAutoFocus ? { onCloseAutoFocus } : {})} onOpenAutoFocus={(event) => {
      event.preventDefault()
      const dialog = event.currentTarget as HTMLElement
      ;((isTouch() ? null : dialog.querySelector('input')) ?? dialog).focus()
    }}>
      {above}
      <Picker {...props} onPick={(id) => { dropSecondClick(); onPick(id); onClose() }} />
    </Dialog>
  )
}
