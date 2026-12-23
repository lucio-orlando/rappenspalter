import type { ExperimentPoint } from '@rappen/core'
import { formatMoney } from '@rappen/core'
import { useId } from 'react'
import { monthShort } from '../strings.ts'
import { cx } from './basics.tsx'
import { useWidth } from './use-width.ts'

const HEIGHT = 190
const LABELS = 26
const TOP = 26

/** Months as points, the usual amount as a line through all of them. What lies under the line was not spent. */
export function ExperimentChart({ points, baseline, baselineLabel, text, months }: { points: ExperimentPoint[]; baseline: number | null; baselineLabel: string; text: string; months: number }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const pattern = useId()
  const top = Math.max(1, baseline ?? 0, ...points.map((p) => p.actual))
  const y = (value: number) => TOP + (HEIGHT - TOP) * (1 - value / (top * 1.08))
  const step = width / months
  const x = (index: number) => step * (index + 0.5)
  const line = (items: { index: number; actual: number }[]) => items.map((p, i) => `${i ? 'L' : 'M'}${x(p.index).toFixed(1)} ${y(p.actual).toFixed(1)}`).join('')
  const all = points.map((p, index) => ({ ...p, index }))
  const run = all.filter((p) => p.phase === 'run')
  const before = all.filter((p) => p.phase === 'before')
  const start = before.length * step
  // The label sits on its line, unless a point of the run is up there.
  const above = baseline !== null && run.some((p) => p.actual > baseline)
  return (
    <div ref={ref} style={{ height: HEIGHT + LABELS }}>
      {width > 0 && (
        <svg role="img" aria-label={text} width={width} height={HEIGHT + LABELS} className="block overflow-visible">
          <defs>
            <pattern id={pattern} width={16} height={16} patternUnits="userSpaceOnUse" y={HEIGHT % 16}>
              <path d="M16 0H0V16" className="fill-none stroke-square" />
            </pattern>
          </defs>
          <rect width={width} height={HEIGHT} fill={`url(#${pattern})`} />
          {baseline !== null &&
            run.filter((p) => !p.excluded).map((p) => (
              <rect key={p.month} x={x(p.index) - 5} width={10} y={Math.min(y(p.actual), y(baseline))} height={Math.abs(y(p.actual) - y(baseline))} className={p.actual <= baseline ? 'fill-green' : 'fill-ochre-mark'} opacity={0.28} />
            ))}
          <path d={`M0 ${HEIGHT}H${width}`} className="stroke-ink" />
          {start > 0 && start < width && <path d={`M${start} ${TOP - 8}V${HEIGHT}`} className="stroke-edge" />}
          <path d={line(before)} className="fill-none stroke-pencil stroke-2" />
          <path d={line(run.filter((p) => !p.excluded))} className="fill-none stroke-green stroke-2" />
          {baseline !== null && (
            <g>
              <path d={`M0 ${y(baseline)}H${width}`} strokeDasharray="5 4" className="stroke-ink" />
              <text x={above ? 3 : width - 3} y={above ? HEIGHT - 8 : y(baseline) - 8} textAnchor={above ? 'start' : 'end'} className="fill-ink stroke-paper stroke-5 text-small font-medium [paint-order:stroke]" strokeLinejoin="round">
                {baselineLabel}
              </text>
            </g>
          )}
          {all.map((p) => (
            <g key={p.month}>
              <rect
                x={x(p.index) - (p.phase === 'run' ? 6 : 4)}
                y={y(p.actual) - (p.phase === 'run' ? 6 : 4)}
                width={p.phase === 'run' ? 12 : 8}
                height={p.phase === 'run' ? 12 : 8}
                className={p.excluded ? 'fill-paper stroke-edge stroke-2' : p.phase === 'run' ? 'fill-green' : 'fill-pencil'}
              />
              {p.phase === 'run' && (
                <text x={x(p.index)} y={y(p.actual) + ((baseline !== null && p.actual > baseline) || y(p.actual) + 30 > HEIGHT ? -14 : 26)} textAnchor="middle" className="fill-ink stroke-paper stroke-5 text-small font-bold tabular-nums [paint-order:stroke]" strokeLinejoin="round">
                  {formatMoney(p.actual, { bare: true })}
                </text>
              )}
              <text x={x(p.index)} y={HEIGHT + 19} textAnchor="middle" className={cx('text-small', p.phase === 'run' ? 'fill-ink font-bold' : 'fill-quiet')}>
                {step < 34 ? monthShort(p.month)[0] : monthShort(p.month)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
