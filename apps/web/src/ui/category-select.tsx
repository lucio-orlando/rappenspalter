import { useCategories } from '../lib/queries.ts'
import { t } from '../strings.ts'
import { Select } from './basics.tsx'

const GROUPS = [['FLEXIBLE', t.overview.flexible], ['FIXED', t.overview.fixed], ['INCOME', 'Income']] as const

export function CategorySelect({ id, value, onChange, describedBy, label, without, empty = t.split.pick }: { id?: string; value: string; onChange: (id: string) => void; describedBy?: string | undefined; label?: string; without?: string[]; empty?: string }) {
  const { list } = useCategories()
  return (
    <Select id={id} aria-label={label} aria-describedby={describedBy} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="" disabled>{empty}</option>
      {GROUPS.map(([kind, name]) => (
        <optgroup key={kind} label={name}>
          {list.filter((c) => c.kind === kind && !without?.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </optgroup>
      ))}
    </Select>
  )
}
