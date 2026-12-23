import { t } from '../../strings.ts'
import { Button, cx } from '../basics.tsx'

type Kind = 'FLEXIBLE' | 'FIXED'

/** What the search found in words, and the way to add what it did not. Inside a category it is added there. */
export function Missing({ typed, found, busy, inside, onAdd }: { typed: string; found: number; busy: boolean; inside: string | null; onAdd?: (kind: Kind) => void }) {
  const p = t.picker
  return (
    <div className={cx(found > 0 && onAdd && 'mt-6 border-t border-rule pt-4')}>
      <p role="status" className={cx(found > 0 && 'sr-only')}>{found > 0 ? p.found(found) : p.nothing(typed)}</p>
      {onAdd && (
        <>
          <p className="text-small break-words text-quiet">{found === 0 ? p.addLead : inside ? p.addAlsoTo(typed, inside) : p.addAlso(typed)}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {inside ? <Button disabled={busy} onClick={() => onAdd('FLEXIBLE')}>{p.addTo(inside)}</Button> : (
              <>
                <Button disabled={busy} onClick={() => onAdd('FLEXIBLE')}>{p.addFlexible}</Button>
                <Button disabled={busy} onClick={() => onAdd('FIXED')}>{p.addFixed}</Button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
