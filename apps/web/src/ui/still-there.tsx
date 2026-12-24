import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { lastActivity, noteActivity, reportActivity } from '../lib/activity.ts'
import { api, ApiError } from '../lib/api.ts'
import { meQuery } from '../lib/queries.ts'
import { forget } from '../lib/session.ts'
import { t } from '../strings.ts'
import { Button } from './basics.tsx'
import { Dialog } from './dialog.tsx'

const MINUTE = 60_000

/** Ends the session when nobody is there, on every screen behind the login. Asks a minute before. */
export function StillThere() {
  const isOutside = useRouterState({ select: (s) => /^\/(login|join|second-step|forgot|reset)/.test(s.location.pathname) })
  // Only looks at what the screens have loaded, and never asks by itself.
  const { data: me } = useQuery({ ...meQuery, enabled: false })
  return !isOutside && me?.idleMinutes ? <Watch minutes={me.idleMinutes} /> : null
}

function Watch({ minutes }: { minutes: number }) {
  const client = useQueryClient()
  const navigate = useNavigate()
  const [asking, setAsking] = useState(false)
  useEffect(() => {
    let isOver = false
    const leave = async () => {
      if (isOver) return
      isOver = true
      // The server ends the session by itself, so this may fail.
      await api.post('/auth/leave').catch(() => null)
      await navigate({ to: '/login', search: { idle: true } })
      forget(client)
    }
    const report = () =>
      void reportActivity().catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'signed-out') void leave()
      })
    const look = () => {
      const quiet = Date.now() - lastActivity()
      if (quiet >= minutes * MINUTE) void leave()
      else setAsking(quiet >= (minutes - 1) * MINUTE)
    }
    const active = () => {
      const quiet = Date.now() - lastActivity()
      // Too late, or the question is open and wants an answer.
      if (quiet >= (minutes - 1) * MINUTE) return look()
      noteActivity()
      report()
    }
    // Opening a page is activity, too.
    noteActivity()
    report()
    const timer = setInterval(look, 5000)
    const events = ['pointerdown', 'keydown', 'wheel'] as const
    for (const name of events) window.addEventListener(name, active, { passive: true })
    document.addEventListener('visibilitychange', look)
    return () => {
      isOver = true
      clearInterval(timer)
      for (const name of events) window.removeEventListener(name, active)
      document.removeEventListener('visibilitychange', look)
    }
  }, [client, navigate, minutes])
  const stay = () => {
    noteActivity()
    setAsking(false)
    void reportActivity().catch(() => null)
  }
  return (
    <Dialog open={asking} onClose={stay} title={t.login.stillThere} lead={t.login.stillThereBody}>
      <Button kind="primary" onClick={stay}>{t.login.here}</Button>
    </Dialog>
  )
}
