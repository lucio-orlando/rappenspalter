import type { CategoryKind } from '@rappen/core'
import { useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Select } from './basics.tsx'

export const CATEGORY_GROUPS: readonly { kind: CategoryKind; name: string }[] = [
  { kind: 'FLEXIBLE', name: t.overview.flexible }, { kind: 'FIXED', name: t.overview.fixed },
  { kind: 'INVESTED', name: t.categories.invested }, { kind: 'INCOME', name: t.categories.income },
]

/** `spendingOnly` is for savings, which are measured for a whole category. */
export function CategorySelect({ id, value, onChange, describedBy, label, without, empty = t.split.pick, spendingOnly = false }: { id?: string; value: string; onChange: (id: string) => void; describedBy?: string | undefined; label?: string; without?: string[]; empty?: string; spendingOnly?: boolean }) {
  const { list, name, isOffered } = useCategories()
  const groups = CATEGORY_GROUPS.filter(({ kind }) => !spendingOnly || kind === 'FLEXIBLE' || kind === 'FIXED')
  // What is chosen stays on the list, also when it is hidden by now.
  const options = list.filter((c) => (isOffered(c) || c.id === value) && !without?.includes(c.id) && !(spendingOnly && c.parentId))
  return (
    <Select id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>{empty}</option>
      {groups.map((group) => (
        <optgroup key={group.kind} label={group.name}>
          {options.filter((c) => c.kind === group.kind).map((c) => <option key={c.id} value={c.id}>{name(c.id)}</option>)}
        </optgroup>
      ))}
    </Select>
  )
}
