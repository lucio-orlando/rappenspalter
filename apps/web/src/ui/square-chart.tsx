import { Link } from '@tanstack/react-router'
import { formatMoney } from '@rappen/core'
import { useId } from 'react'
import { monthShort, monthYear, chf } from '../strings.ts'
import { cx } from './basics.tsx'
import { useWidth } from './use-width.ts'

export type Tone = 'now' | 'before' | 'mark'
export interface SquareColumn {
  month: string
  bars: { value: number; tone: Tone; label?: boolean }[]
  strong?: boolean
}

const FILL: Record<Tone, string> = { now: 'fill-green', before: 'fill-pencil', mark: 'fill-ochre-mark' }
const STEPS = [2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000, 2000000, 5000000, 10000000, 25000000, 100000000, 500000000]

/** How much one square stands for, so that the tallest column still fits. */
export function squareValue(columns: SquareColumn[], cellsPerBar: number, rows: number): number {
  const values = columns.flatMap((c) => c.bars.map((b) => b.value))
  const span = Math.max(0, ...values) - Math.min(0, ...values)
  return STEPS.find((step) => span / step / cellsPerBar <= rows - 1) ?? STEPS.at(-1)!
}

/** Squares filled one by one, two in a row, like counting in a school notebook. */
export function squares(value: number, square: number, x: number, zero: number, cell: number, perRow: number): string {
  const total = Math.abs(value) / square
  const direction = value < 0 ? 1 : -1
  let path = ''
  for (let i = 0; i < Math.ceil(total - 0.08); i++) {
    const part = Math.min(1, total - i)
    const row = Math.floor(i / perRow)
    const left = x + (i % perRow) * cell + 0.5
    const top = zero + (direction === -1 ? -(row + 1) * cell : row * cell) + 0.5
    // A square that is only partly used fills up from the zero line.
    const height = (cell - 1) * part
    path += `M${left.toFixed(1)} ${(direction === -1 ? top + cell - 1 - height : top).toFixed(1)}h${(cell - 1).toFixed(1)}v${height.toFixed(1)}h${(1 - cell).toFixed(1)}z`
  }
  return path
}

export function SquareChart({ columns, text, usual, rows = 14, links, className }: {
  columns: SquareColumn[]
  /** Everything the picture says, in words. */
  text: string
  usual?: number | null
  rows?: number
  links?: boolean
  className?: string
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const pattern = useId()
  const barsPerColumn = Math.max(1, ...columns.map((c) => c.bars.length))
  const perBar = barsPerColumn > 1 ? 1 : 2
  const cellsPerColumn = barsPerColumn * perBar + 1
  const count = Math.max(columns.length, 1)
  const cell = width / (count * cellsPerColumn)
  const square = squareValue(columns, perBar, rows)
  const values = columns.flatMap((c) => c.bars.map((b) => b.value))
  const rowsFor = (value: number) => Math.ceil(Math.abs(value) / square / perBar - 0.02)
  const up = Math.max(...values.map((v) => (v > 0 ? rowsFor(v) : 0)), 1) + 2
  const down = Math.max(...values.map((v) => (v < 0 ? rowsFor(v) : 0)), 0)
  const zero = up * cell
  const bottom = (up + down) * cell
  const LABELS = 26
  const small = cell * cellsPerColumn < 44

  return (
    <div className={className}>
      {/* The height follows from the width alone, so it is reserved before anything is drawn. */}
      <div ref={ref} className="relative" style={{ aspectRatio: width ? undefined : `${count * cellsPerColumn} / ${up + down}`, height: width ? bottom + LABELS : undefined }}>
        {width > 0 && (
          <svg role="img" aria-label={text} width={width} height={bottom + LABELS} className="block overflow-visible">
            <defs>
              <pattern id={pattern} width={cell} height={cell} patternUnits="userSpaceOnUse">
                <path d={`M${cell} 0H0V${cell}`} className="fill-none stroke-square" />
              </pattern>
            </defs>
            <rect width={width} height={bottom} fill={`url(#${pattern})`} />
            <path d={`M0 ${bottom}H${width}V0`} className="fill-none stroke-square" />
            {columns.map((column, i) =>
              column.bars.map((bar, b) => (
                <path
                  key={`${column.month}-${b}`}
                  d={squares(bar.value, square, (i * cellsPerColumn + b * perBar + 0.5) * cell, zero, cell, perBar)}
                  className={cx(FILL[bar.value < 0 ? 'mark' : bar.tone], 'transition-[fill] duration-200')}
                />
              )),
            )}
            <path d={`M0 ${zero}H${width}`} className="stroke-ink" />
            {typeof usual === 'number' && usual > 0 && (
              <path d={`M0 ${zero - (usual / square / perBar) * cell}H${width}`} strokeDasharray="5 4" className="stroke-ink" />
            )}
            {columns.map((column, i) => {
              const middle = (i * cellsPerColumn + (cellsPerColumn - 1) / 2 + 0.5) * cell
              // Next to a taller column on a phone there is no room for a number.
              const inTheWay = small && [columns[i - 1], columns[i + 1]].some((c) => c?.bars.some((b) => b.label && b.value > column.bars[0]!.value))
              const labelled = inTheWay ? undefined : column.bars.find((b) => b.label)
              const top = labelled && zero - Math.max(0, Math.ceil(labelled.value / square / perBar - 0.02)) * cell - 7
              return (
                <g key={column.month}>
                  <text x={middle} y={bottom + 19} textAnchor="middle" className={cx('text-small', column.strong ? 'fill-ink font-bold' : 'fill-quiet')}>
                    {small ? monthShort(column.month)[0] : monthShort(column.month)}
                  </text>
                  {labelled && (
                    <text
                      x={small && i === count - 1 ? width : middle}
                      y={top}
                      textAnchor={small && i === count - 1 ? 'end' : 'middle'}
                      className="fill-ink stroke-paper stroke-5 text-body font-bold tabular-nums [paint-order:stroke]"
                      strokeLinejoin="round"
                    >
                      {formatMoney(labelled.value, { bare: true })}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        )}
        {links && !small && width > 0 && (
          <div className="absolute inset-0 flex">
            {columns.map((column) => (
              <Link
                key={column.month}
                to="/month/$month"
                params={{ month: column.month }}
                aria-current={column.strong ? 'page' : undefined}
                aria-label={`${monthYear(column.month)}, ${chf(column.bars[0]!.value)}`}
                className="flex-1 transition-colors duration-150 hover:bg-ink/5"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
