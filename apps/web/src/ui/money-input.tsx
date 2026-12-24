import { isTooLarge, parseAmount } from '@rappen/core'
import { type ComponentProps, useState } from 'react'
import { plainAmount } from '../strings.ts'
import { cx, Input } from './basics.tsx'

/** An amount as text while typing, as Rappen for everybody else. Null means it is not a number yet. */
export function MoneyInput({ amount, onAmount, className, ...props }: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & { amount: number | null; onAmount: (amount: number | null, isEmpty: boolean, isTooLarge: boolean) => void }) {
  const [text, setText] = useState(amount === null ? '' : plainAmount(amount))
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-quiet">CHF</span>
      <Input
        {...props}
        inputMode="decimal"
        autoComplete="off"
        className={cx('pl-13 tabular-nums', className)}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          const isEmpty = !e.target.value.trim()
          onAmount(isEmpty ? null : parseAmount(e.target.value), isEmpty, isTooLarge(e.target.value))
        }}
      />
    </span>
  )
}
