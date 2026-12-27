import { Dialog as Radix } from 'radix-ui'
import { type ReactNode, useEffect, useRef } from 'react'
import { t } from '../strings.ts'
import { Button, cx } from './basics.tsx'

/** The way to finish, which stays at the bottom of the window while a long list scrolls. */
export const DialogFooter = ({ className, children }: { className?: string; children: ReactNode }) => (
  <div className={cx('sticky -bottom-6 z-10 -mx-5 -mb-6 border-t bg-sheet px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:-mx-8 md:px-8', className)}>{children}</div>
)

/** The footer of a form: another way out on the left, if there is one, then Cancel and Save. */
export const Actions = ({ onCancel, disabled, describedBy, children }: { onCancel: () => void; disabled: boolean; describedBy?: string | undefined; children?: ReactNode }) => (
  <DialogFooter className="flex flex-wrap justify-end gap-3 border-rule">
    {children}
    <Button onClick={onCancel}>{t.common.cancel}</Button>
    {/* Three next to each other need the room on a phone. */}
    <Button kind="primary" type="submit" className={cx(!children && '!px-8')} aria-describedby={describedBy} disabled={disabled}>{t.common.save}</Button>
  </DialogFooter>
)

/** A sheet from below on a phone, a panel in the middle on larger screens. Without `onClose` only what is in it leads on. `tall` keeps its height whatever is in it, so that it does not jump. */
export function Dialog({ open, onClose, title, lead, tall, children, onOpenAutoFocus, onCloseAutoFocus }: { open: boolean; onClose: (() => void) | null; title: string; lead?: ReactNode; tall?: boolean; children: ReactNode; onOpenAutoFocus?: (event: Event) => void; onCloseAutoFocus?: (event: Event) => void }) {
  const before = useRef<Element | null>(null)
  const content = useRef<HTMLDivElement>(null)
  // A button that is switched off while it saves loses the focus, and then no key reaches the window. The top one answers.
  useEffect(() => {
    if (!open || !onClose) return
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.target !== document.body) return
      if ([...document.querySelectorAll('[role=dialog]')].at(-1) === content.current) onClose()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [open, onClose])
  return (
    <Radix.Root open={open} onOpenChange={(next) => !next && onClose?.()}>
      <Radix.Portal>
        {/* As high as the window, so that a second one also covers the first. */}
        <Radix.Overlay className="fixed inset-0 z-50 animate-fade bg-veil" onMouseDown={(event) => event.preventDefault()} {...(onClose && { onClick: onClose })} />
        <Radix.Content
          ref={content}
          {...(lead ? {} : { 'aria-describedby': undefined })}
          // With one window on top of another, Radix let the lower one answer. Here Escape closes the one with the focus,
          // and a click closes the one whose veil it hits.
          onPointerDownOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
            event.stopPropagation()
            onClose?.()
          }}
          onOpenAutoFocus={(event) => {
            before.current = document.activeElement
            onOpenAutoFocus?.(event)
          }}
          // Back to where the person was. Radix only does that for its own buttons.
          onCloseAutoFocus={(event) => {
            onCloseAutoFocus?.(event)
            if (event.defaultPrevented) return
            event.preventDefault()
            if (before.current instanceof HTMLElement) before.current.focus({ preventScroll: true })
          }}
          className={cx('fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] animate-enter overflow-y-auto overscroll-contain bg-sheet px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-lift md:inset-x-auto md:top-1/2 md:bottom-auto md:left-1/2 md:w-[34rem] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-sm md:px-8 md:pt-8', tall && 'h-[54rem]')}
        >
          <div className="flex items-start justify-between gap-4">
            <Radix.Title className="text-title font-semibold tracking-tight">{title}</Radix.Title>
            {onClose && <Radix.Close className="-mt-2 -mr-3 grid size-11 shrink-0 place-items-center text-quiet hover:text-ink" aria-label={t.common.close}>
              <svg aria-hidden viewBox="0 0 16 16" className="size-4 stroke-current stroke-2">
                <path d="m2 2 12 12M14 2 2 14" />
              </svg>
            </Radix.Close>}
          </div>
          {lead && <Radix.Description className="mt-1 text-quiet">{lead}</Radix.Description>}
          <div className="mt-6">{children}</div>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
