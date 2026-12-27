import { useState } from 'react'
import { readTheme, setTheme, type Theme } from '../lib/theme.ts'
import { t } from '../strings.ts'
import { Choice, Section } from './basics.tsx'

const h = t.household

export const Look = () => <Section title={h.look}><LookChoice /></Section>

export function LookChoice() {
  const [theme, choose] = useState<Theme>(readTheme)
  return (
    <Choice hideLabel label={h.look} value={theme} options={(['system', 'light', 'dark'] as const).map((x) => [x, h.themes[x]] as const)} onChange={(next) => { setTheme(next); choose(next) }} />
  )
}
