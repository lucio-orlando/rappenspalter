import { useState } from 'react'
import { readTheme, setTheme, type Theme } from '../lib/theme.ts'
import { t } from '../strings.ts'
import { Choice, Section } from './basics.tsx'

const h = t.household

export function Look() {
  const [theme, choose] = useState<Theme>(readTheme)
  return (
    <Section title={h.look}>
      <Choice hideLabel label={h.look} value={theme} options={(['system', 'light', 'dark'] as const).map((x) => [x, h.themes[x]] as const)} onChange={(next) => { setTheme(next); choose(next) }} />
    </Section>
  )
}
