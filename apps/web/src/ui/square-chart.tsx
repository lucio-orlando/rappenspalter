import { Link, type LinkProps } from '@tanstack/react-router'
import { formatMoney } from '@rappen/core'
import { type KeyboardEvent, type PointerEvent, type ReactNode, useId, useState } from 'react'
import { chf, monthShort, monthYear, t } from '../strings.ts'
import { cx } from './basics.tsx'
import { useWidth } from './use-width.ts'

export type Tone = 'now' | 'before' | 'mark' | 'fixed'
/** What the numbers of a month say. With a tone it is also the legend. */
export interface Fact { label: string; amount: number; tone?: Tone | 'line' }
export interface SquareColumn {
  month: string
  /** Next to each other. One with parts is stacked from them, the first at the bottom. */
  bars: { value: number; tone: Tone; label?: boolean; parts?: { value: number; tone: Tone }[] }[]
  /** A line across the column, to compare it with. */
  line?: number
  strong?: boolean
  /** No file was imported for it, so it is empty and not zero. */
  missing?: boolean
  facts: Fact[]
}

const FILL: Record<Tone, string> = { now: 'fill-green', before: 'fill-pencil', mark: 'fill-ochre-mark', fixed: 'fill-ink' }
const SWATCH: Record<Tone | 'line', string> = { now: 'size-3 bg-green', before: 'size-3 bg-pencil', mark: 'size-3 bg-ochre-mark', fixed: 'size-3 bg-ink', line: 'h-0.5 w-4 bg-ink' }
export const Swatch = ({ tone }: { tone: Tone | 'line' }) => <span aria-hidden className={cx('inline-block shrink-0', SWATCH[tone])} />

const POWERS = [100, 1000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000]
const roundTo = (factors: number[]) => POWERS.flatMap((p) => factors.map((f) => f * p))
/** What one row of squares may stand for: 1, 1.25, 1.50 … francs and up. */
const ROWS = roundTo([1, 1.25, 1.5, 2, 2.5, 3, 4, 5])
const isRound = (amount: number) => [1, 1.5, 2, 2.5, 3, 4, 5].some((f) => POWERS.some((p) => f * p === amount))

const LABELS = 28
const LABEL_ABOVE = 26
const LEAST_ROWS = 4
const heightFor = (width: number) => (width < 480 ? 210 : 280)

/** How the squares and the scale come out for a width. */
function measure(columns: SquareColumn[], usual: number, width: number) {
  const values = [0, usual, ...columns.flatMap((c) => [c.line ?? 0, ...c.bars.map((b) => b.value)])]
  const [most, least] = [Math.max(...values), Math.min(...values)]
  // Room for the numbers of the scale, which can be one digit longer than the largest value.
  const gutter = Math.ceil(formatMoney(Math.max(most, -least) * 1.4, { bare: true }).length * 8.2 + (least < 0 ? 8 : 0)) + 10
  const barsPerColumn = Math.max(1, ...columns.map((c) => c.bars.length))
  const above = columns.some((c) => c.bars.some((b) => b.label)) ? LABEL_ABOVE : 8
  const share = Math.max(1, width - gutter) / Math.max(columns.length, 1)
  const perBar = barsPerColumn > 1 || share < 18 ? 1 : 2
  // With a few months the columns start at the left and leave the rest of the paper empty: larger squares would not fit in the height.
  const cell = Math.min(share / (barsPerColumn * perBar + 1), (heightFor(width) - above) / LEAST_ROWS)
  const room = cell * (barsPerColumn * perBar + 1)
  const rows = Math.max(LEAST_ROWS, Math.floor((heightFor(width) - above) / cell + 1e-6))
  const stepOf = (row: number) => [1, 2, 4, 5, 10, 20].find((n) => n * cell >= 30 && isRound(n * row)) ?? 5
  // The tightest that fits, unless one of the next has a scale with more than one number on it.
  const fitting = ROWS.filter((r) => Math.ceil(most / r) + Math.ceil(-least / r) <= rows).slice(0, 3)
  const row = fitting.find((r) => stepOf(r) * r * 2 <= most - least) ?? fitting[0] ?? ROWS.at(-1)!
  const down = Math.ceil(-least / row)
  const up = rows - down
  const every = stepOf(row)
  const ticks: number[] = []
  for (let n = -Math.floor(down / every) * every; n <= up; n += every) ticks.push(n * row)
  const top = heightFor(width) - rows * cell
  const y = (value: number) => top + (up - value / row) * cell
  return { gutter, perBar, cell, room, ticks, top, bottom: top + rows * cell, y }
}

/**
 * Amounts per month on squared paper. A column is exactly as tall as its amount, the scale says how much that is,
 * and the line above has the numbers of one month: the picked one, or the last.
 */
export function SquareChart({ columns, label, text, usual = null, links, onward, start }: {
  columns: SquareColumn[]
  /** What it is about, in a few words. */
  label: string
  /** Everything the picture says, in words. */
  text: string
  usual?: number | null
  links?: boolean
  /** Where the picked month leads, below its numbers. */
  onward?: (month: string) => { link: LinkProps; name: string }
  /** The month whose numbers are there first. */
  start?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<string | null>(null)
  // A click keeps a month, so that the mouse can go up to its link.
  const [kept, setKept] = useState<string | null>(null)
  const paper = useId()
  const count = columns.length
  const strong = columns.findLastIndex((c) => c.strong)
  const found = columns.findIndex((c) => c.month === (picked ?? kept))
  const at = found >= 0 ? found : (start ?? (strong >= 0 ? strong : count - 1))
  const current = columns[at]
  if (!current) return null
  const isLeading = links && width >= 640
  const scale = measure(columns, usual ?? 0, width)
  const next = !current.missing && onward?.(current.month)
  const say = (c: SquareColumn) => `${monthYear(c.month)}, ${c.missing ? t.trends.missing : c.facts.map((f) => `${f.label} ${chf(f.amount)}`).join(', ')}`
  return (
    <div>
      <Facts column={current}>
        {links && !isLeading && !current.strong && !current.missing && <Link to="/month/$month" params={{ month: current.month }} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{t.trends.open(current.month)}</Link>}
        {next && <Link {...next.link} className="inline-flex min-h-11 items-center underline decoration-edge underline-offset-4 hover:decoration-ink">{next.name}</Link>}
      </Facts>
      {/* The height is known before anything is drawn. */}
      <div ref={ref} className="relative" style={{ height: heightFor(width || 640) + LABELS }}>
        {width > 0 && <Drawing {...{ columns, usual, width, paper, text, at }} />}
        {width > 0 && (isLeading ? (
          <div className="absolute inset-y-0 flex" style={{ left: scale.gutter, width: scale.room * count }} onPointerLeave={() => setPicked(null)}>
            {columns.map((c) => (c.missing ? <span key={c.month} className="flex-1" onPointerEnter={() => setPicked(c.month)} /> : (
              <Link key={c.month} to="/month/$month" params={{ month: c.month }} aria-current={c.strong ? 'page' : undefined} aria-label={say(c)} className="flex-1"
                onPointerEnter={() => setPicked(c.month)} onFocus={() => setPicked(c.month)} onBlur={() => setPicked(null)} />
            )))}
          </div>
        ) : <Finger {...{ label, count, at }} left={scale.gutter} width={scale.room * count} say={say(current)} onPick={(i) => setPicked(i === null ? null : columns[i]!.month)} onKeep={(i) => setKept(columns[i]!.month)} />)}
      </div>
    </div>
  )
}

/** The numbers of one month. It stands in one place, so nothing lies over the picture, and it works without a mouse. */
function Facts({ column, children }: { column: SquareColumn; children?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1">
      <p className="min-h-6 font-semibold max-md:w-full md:min-w-36">{monthYear(column.month)}</p>
      {column.missing ? <p className="text-quiet">{t.trends.missing}</p> : (
        <dl className="flex flex-wrap gap-x-6 gap-y-1">
          {column.facts.map((f) => (
            <div key={f.label} className="flex items-center gap-2">
              <dt className="flex items-center gap-2 text-quiet">{f.tone && <Swatch tone={f.tone} />}{f.label}</dt>
              <dd className={cx('font-semibold whitespace-nowrap tabular-nums', f.amount < 0 && 'text-ochre')}>{chf(f.amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </div>
  )
}

/** One control for the whole picture: point, drag a finger, or use the arrow keys. */
function Finger({ label, count, at, left, width, say, onPick, onKeep }: { label: string; count: number; at: number; left: number; width: number; say: string; onPick: (index: number | null) => void; onKeep: (index: number) => void }) {
  const under = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / box.width) * count)))
  }
  const key = (event: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: count - 1 }[event.key]
    if (to === undefined) return
    event.preventDefault()
    // On Month the same keys go to another month.
    event.nativeEvent.stopImmediatePropagation()
    onPick(null)
    onKeep(Math.max(0, Math.min(count - 1, to)))
  }
  return (
    <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={count} aria-valuenow={at + 1} aria-valuetext={say}
      className="absolute inset-y-0 cursor-crosshair touch-pan-y rounded-sm" style={{ left, width }}
      onPointerDown={(event) => onKeep(under(event))}
      onPointerMove={(event) => { if (event.pointerType === 'mouse' && !event.buttons) onPick(under(event)); else if (event.buttons) { onPick(null); onKeep(under(event)) } }}
      onPointerLeave={() => onPick(null)} onKeyDown={key} />
  )
}

function Drawing({ columns, usual, width, paper, text, at }: { columns: SquareColumn[]; usual: number | null; width: number; paper: string; text: string; at: number }) {
  const { gutter, perBar, cell, room, ticks, top, bottom, y } = measure(columns, usual ?? 0, width)
  const zero = y(0)
  const isTight = room < 44
  // Where not even the first letters fit, every second or third month has one.
  const every = Math.ceil(15 / room)
  const grid = (id: string, look: string) => (
    <pattern id={id} x={gutter} y={top} width={cell} height={cell} patternUnits="userSpaceOnUse"><path d={`M${cell} 0H0V${cell}`} className={cx('fill-none', look)} /></pattern>
  )
  const block = (x: number, from: number, to: number, wide: number) => ({ x: x + 0.5, y: Math.min(y(from), y(to)), width: Math.max(1, wide - 0.5), height: Math.max(Math.abs(y(from) - y(to)), from === to ? 0 : 1) })
  return (
    <svg role="img" aria-label={text} width={width} height={bottom + LABELS} className="block overflow-visible">
      <defs>{grid(paper, 'stroke-square')}{grid(`${paper}-cut`, 'stroke-paper')}</defs>
      <rect x={gutter} y={top} width={width - gutter} height={bottom - top} fill={`url(#${paper})`} />
      <path d={`M${gutter} ${bottom}H${width}V${top}`} className="fill-none stroke-square" />
      <rect x={gutter + at * room} y={top} width={room} height={bottom - top} className="fill-ink opacity-6" />
      {ticks.map((tick) => (
        <g key={tick}>
          {tick !== 0 && <path d={`M${gutter} ${y(tick)}H${width}`} className="stroke-pencil opacity-50" />}
          <text x={gutter - 9} y={y(tick) + 5} textAnchor="end" className="fill-quiet text-small tabular-nums">{formatMoney(tick, { bare: true })}</text>
        </g>
      ))}
      {columns.map((column, i) => column.bars.map((bar, b) => {
        const x = gutter + i * room + (b * perBar + 0.5) * cell
        let from = 0
        const parts = (bar.parts ?? [bar]).filter((p) => p.value !== 0).map((p) => {
          const part = { ...block(x, from, from + p.value, perBar * cell), look: FILL[p.value < 0 ? 'mark' : p.tone] }
          from += p.value
          return part
        })
        return (
          <g key={`${column.month}-${b}`}>
            {parts.map(({ look, ...box }, n) => (
              <g key={n}>
                <rect {...box} className={cx(look, 'transition-[fill] duration-200')} />
                {/* The squares go through the ink, as on paper. */}
                {cell >= 7 && <rect {...box} fill={`url(#${paper}-cut)`} className="opacity-45" />}
                {n > 0 && <path d={`M${box.x} ${box.y + box.height}h${box.width}`} className="stroke-paper stroke-2" />}
              </g>
            ))}
          </g>
        )
      }))}
      <path d={`M${gutter} ${zero}H${width}`} className="stroke-ink" />
      {columns.map((c, i) => c.line !== undefined && !c.missing && (
        <g key={c.month}>
          <path d={`M${gutter + i * room + 1} ${y(c.line)}h${room - 2}`} className="stroke-paper stroke-6" />
          <path d={`M${gutter + i * room + 1} ${y(c.line)}h${room - 2}`} className="stroke-ink stroke-2" />
        </g>
      ))}
      {usual !== null && usual > 0 && <path d={`M${gutter} ${y(usual)}H${width}`} strokeDasharray="6 4" className="stroke-ink stroke-[1.500]" />}
      {columns.map((column, i) => {
        const middle = gutter + (i + 0.5) * room
        // Next to a taller column there is no room for a number on a phone.
        const isInTheWay = isTight && [columns[i - 1], columns[i + 1]].some((c) => c?.bars.some((b) => b.value > column.bars[0]!.value && (b.label || y(b.value) < y(column.bars[0]!.value) - 4)))
        const labelled = isInTheWay ? undefined : column.bars.find((b) => b.label)
        const atEnd = isTight && i === columns.length - 1
        return (
          <g key={column.month}>
            {(columns.length - 1 - i) % every === 0 && (
              <text x={middle} y={bottom + 20} textAnchor="middle" className={cx('text-small', i === at ? 'fill-ink font-bold' : 'fill-quiet')}>{isTight ? monthShort(column.month)[0] : monthShort(column.month)}</text>
            )}
            {labelled && (
              <text x={atEnd ? width : middle} y={y(Math.max(0, labelled.value)) - 8} textAnchor={atEnd ? 'end' : 'middle'} strokeLinejoin="round" className="fill-ink stroke-paper stroke-5 text-body font-bold tabular-nums [paint-order:stroke]">
                {formatMoney(labelled.value, { bare: true })}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** A small picture without a scale: only the shape. The last months, which the words next to it are about, are green. */
export function Spark({ amounts, now = 0, className }: { amounts: number[]; now?: number; className?: string }) {
  const most = Math.max(1, ...amounts)
  const step = 100 / Math.max(amounts.length, 1)
  return (
    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className={cx('block w-full', className)}>
      {amounts.map((a, i) => a > 0 && <rect key={i} x={i * step + step * 0.12} width={step * 0.76} y={100 - (a / most) * 100} height={(a / most) * 100} className={i >= amounts.length - now ? 'fill-green' : 'fill-pencil'} />)}
      <path d="M0 100H100" vectorEffect="non-scaling-stroke" className="stroke-edge" />
    </svg>
  )
}
