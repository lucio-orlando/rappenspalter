import { t } from '../strings.ts'
import { LEVELS } from './row-dialog.tsx'

export const PrivacyLevels = ({ partner }: { partner: string }) => (
  <dl className="border-t border-rule">
    {LEVELS.map(([level, name]) => (
      <div key={level} className="grid border-b border-rule py-3 md:grid-cols-[10rem_1fr]">
        <dt className="font-semibold">{name}</dt>
        <dd className="text-quiet">{t.privacy.explain(level, partner)}</dd>
      </div>
    ))}
  </dl>
)
