import type { ReactNode } from 'react'
import { t } from '../strings.ts'
import { Coin } from './basics.tsx'
import { PickLanguage } from './language.tsx'

/** Around everything that comes before the login: one thing to do, and the choice of the language. */
export const Outside = ({ children, onLanguage, canPick = true }: { children: ReactNode; onLanguage?: () => void; canPick?: boolean }) => (
  <div className="mx-auto max-w-[70rem] px-5 pb-16 md:px-10">
    <header className="flex min-h-11 items-center justify-between gap-4 pt-4 md:pt-8">
      <p className="flex min-h-11 items-center gap-2 font-bold tracking-tight"><Coin className="size-7" />{t.app}</p>
      {canPick && <PickLanguage {...(onLanguage ? { onLeave: onLanguage } : {})} />}
    </header>
    <main className="max-w-xl pt-8 md:pt-14">{children}</main>
  </div>
)
