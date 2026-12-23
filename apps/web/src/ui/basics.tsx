import { Link } from '@tanstack/react-router'
import { Slot } from 'radix-ui'
import { type ComponentProps, type ReactNode, useEffect, useId, useRef } from 'react'
import { ApiError } from '../lib/api.ts'
import { chf, chfExact, t } from '../strings.ts'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

const BUTTON = {
  primary: 'bg-green text-on-green px-5 font-semibold hover:brightness-110 active:brightness-95',
  secondary: 'border border-edge px-5 font-medium hover:border-ink active:bg-rule/50',
  quiet: 'px-3 -mx-3 font-medium text-quiet hover:text-ink underline decoration-edge decoration-1 underline-offset-4 hover:decoration-ink',
  danger: 'border border-red text-red px-5 font-semibold hover:bg-red hover:text-paper',
}

export function Button({
  kind = 'secondary',
  asChild,
  className,
  ...props
}: ComponentProps<'button'> & { kind?: keyof typeof BUTTON; asChild?: boolean }) {
  const Tag = asChild ? Slot.Root : 'button'
  return (
    <Tag
      {...(asChild ? {} : { type: props.type ?? 'button' })}
      {...props}
      className={cx(
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm text-center break-words transition-[filter,border-color,color,background-color] duration-150',
        'disabled:pointer-events-none disabled:opacity-50',
        BUTTON[kind],
        className,
      )}
    />
  )
}

/** Right-aligned and exact in lists, whole francs in overviews. */
export const Money = ({ amount, exact = false, className }: { amount: number; exact?: boolean; className?: string }) => (
  <span className={cx('whitespace-nowrap tabular-nums', className)}>{exact ? chfExact(amount) : chf(amount)}</span>
)

/** The one big number of a screen. A long amount gets smaller, so it stays in its column and on one line. */
export function Hero({ amount }: { amount: number }) {
  const WIDTH = 0.56 // of a character, in em
  return (
    <span className="@container block py-1 tracking-[-0.045em]">
      <span className="-ml-[0.030em] block font-semibold leading-[0.95]" style={{ fontSize: `min(var(--text-hero), calc(100cqi / ${(chf(amount).length * WIDTH).toFixed(2)}))` }}>
        <Money amount={amount} />
      </span>
    </span>
  )
}

/** A shop as the subject of a screen: large, unless its name is a sentence. */
export const shopSize = (name: string, large: string) => (name.length > 30 ? 'text-title leading-tight tracking-tight' : large)

/** The heading of a screen. It takes focus when the screen opens, so screen readers start in the right place. */
export function ScreenTitle({ children, className, quiet }: { children: ReactNode; className?: string; quiet?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!quiet) ref.current?.focus({ preventScroll: true })
  }, [quiet])
  return (
    <h1 ref={ref} tabIndex={-1} className={cx('text-title font-semibold tracking-tight', className)}>
      {children}
    </h1>
  )
}

export function Section({ title, aside, children, className, large }: { title: string; aside?: ReactNode; children: ReactNode; className?: string; large?: boolean }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={cx('mt-14 first:mt-0', className)}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-6">
        <h2 id={id} className={cx('font-semibold tracking-tight', large ? 'text-title' : 'text-lead')}>
          {title}
        </h2>
        {aside && <div className="text-quiet">{aside}</div>}
      </div>
      {children}
    </section>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null | undefined; children: (id: string, describedBy: string | undefined) => ReactNode }) {
  const id = useId()
  const note = error || hint
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-small font-medium text-quiet">
        {label}
      </label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <p id={`${id}-note`} className={cx('mt-1 text-small', error ? 'text-red' : 'text-quiet')}>
          {note}
        </p>
      )}
    </div>
  )
}

export const CONTROL = 'min-h-11 w-full rounded-sm border border-edge bg-sheet px-3 text-body text-ink transition-colors hover:border-ink disabled:opacity-60'
export const Input = ({ className, ...props }: ComponentProps<'input'>) => <input {...props} className={cx(CONTROL, 'placeholder:text-quiet', className)} />

export function Select({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <span className="relative block">
      <select {...props} className={cx(CONTROL, 'appearance-none truncate pr-9', className)}>
        {children}
      </select>
      <svg aria-hidden viewBox="0 0 12 8" className="pointer-events-none absolute top-1/2 right-3 w-3 -translate-y-1/2 fill-none stroke-quiet stroke-2">
        <path d="m1 1.500 5 5 5-5" />
      </svg>
    </span>
  )
}

/** Two or three choices next to each other. Native radio buttons, so arrow keys work. */
export function Choice<T extends string>({ label, value, options, onChange, hideLabel }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; hideLabel?: boolean }) {
  const name = useId()
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-1 block text-small font-medium text-quiet'}>{label}</legend>
      <div className="inline-flex max-w-full rounded-sm border border-edge">
        {options.map(([option, text]) => (
          <label
            key={option}
            className={cx(
              'flex min-h-11 min-w-11 cursor-pointer items-center border-l border-edge px-2.5 text-center break-words md:px-4 transition-colors duration-150 first:border-l-0 has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-green',
              option === value ? 'bg-ink font-semibold text-paper' : 'hover:bg-rule/60',
            )}
          >
            <input type="radio" name={name} className="sr-only" checked={option === value} onChange={() => onChange(option)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Choices below each other, with room for a line about each. */
export function Options<T extends string>({ label, value, options, onChange }: { label: string; value: T | null; options: readonly { value: T; name: string; note?: string; disabled?: boolean }[]; onChange: (value: T) => void }) {
  const id = useId()
  return (
    <fieldset>
      <legend className="mb-1 block text-small font-medium text-quiet">{label}</legend>
      <div className="border-t border-rule">
        {options.map((o) => (
          <label key={o.value} className={cx('flex min-h-12 items-center gap-3 border-b border-rule py-2', o.disabled ? 'text-quiet' : 'cursor-pointer')}>
            <input type="radio" name={id} className="size-5 shrink-0 accent-green" aria-labelledby={`${id}-${o.value}`} aria-describedby={o.note ? `${id}-${o.value}-note` : undefined} checked={o.value === value} disabled={o.disabled} onChange={() => onChange(o.value)} />
            <span className="min-w-0">
              <span id={`${id}-${o.value}`} className="block font-medium break-words">{o.name}</span>
              {o.note && <span id={`${id}-${o.value}-note`} className="block text-small text-quiet">{o.note}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const messageFor = (error: unknown) => t.errors[error instanceof ApiError ? error.code : 'unexpected']

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="max-w-xl border-l-4 border-red py-1 pl-5">
      <p className="text-lead font-semibold">{t.errorTitle}</p>
      <p className="mt-1 text-quiet">{messageFor(error)}</p>
      {onRetry && (
        <Button className="mt-4" onClick={onRetry}>
          {t.common.retry}
        </Button>
      )}
    </div>
  )
}

/** Holds the place of what is coming, in the size it will have. */
export const Placeholder = ({ className }: { className?: string }) => <div aria-hidden className={cx('animate-breathe rounded-sm bg-rule', className)} />
export const Loading = ({ children }: { children: ReactNode }) => (
  <div role="status" aria-label={t.common.loading}>
    {children}
  </div>
)

export function Empty({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <div className="squares max-w-2xl px-6 py-14 md:px-10">
      <p className="text-title font-semibold tracking-tight">{title}</p>
      <p className="mt-2 max-w-md text-quiet">{body}</p>
      {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
    </div>
  )
}

/** The way out of an empty screen. */
export const ImportFile = () => <Button asChild kind="primary"><Link to="/import">{t.common.importFile}</Link></Button>

export function Coin({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className}>
      <path d="M14.500 4a12 12 0 0 0 0 24z" className="fill-green" />
      <path d="M17.500 7a10.500 10.500 0 0 1 0 21z" className="fill-ochre-mark" />
    </svg>
  )
}
