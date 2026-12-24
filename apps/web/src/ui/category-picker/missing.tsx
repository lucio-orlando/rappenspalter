import { t } from '../../strings.ts'
import { Button, cx } from '../basics.tsx'

type Kind = 'FLEXIBLE' | 'FIXED'

/** What can be done when the search did not find it: show a hidden one again, or add it. Inside a category it is added there. */
export function Missing({ typed, found, busy, inside, hidden, onShow, onAdd }: { typed: string; found: number; busy: boolean; inside: string | null; hidden?: string; onShow?: () => void; onAdd?: (kind: Kind) => void }) {
  const p = t.picker
  return (
    <div className={cx('grid gap-6', found > 0 && (onAdd || onShow) && 'mt-6 border-t border-rule pt-4')}>
      {onShow && (
        <div>
          {found > 0 && <p className="text-small break-words text-quiet">{p.hidden(hidden!)}</p>}
          <Button className="mt-3" disabled={busy} onClick={onShow}>{p.showAgain}</Button>
        </div>
      )}
      {onAdd && (
        <div>
          <p className="text-small break-words text-quiet">{found === 0 && !onShow ? p.addLead : inside ? p.addAlsoTo(typed, inside) : p.addAlso(typed)}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {inside ? <Button disabled={busy} onClick={() => onAdd('FLEXIBLE')}>{p.addTo(inside)}</Button> : (
              <>
                <Button disabled={busy} onClick={() => onAdd('FLEXIBLE')}>{p.addFlexible}</Button>
                <Button disabled={busy} onClick={() => onAdd('FIXED')}>{p.addFixed}</Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
