import { useMutation, useQuery } from '@tanstack/react-query'
import type { InviteDto } from '@rappen/core'
import { api } from '../../lib/api.ts'
import { meQuery } from '../../lib/queries.ts'
import { carryCode, useLogout } from '../../lib/session.ts'
import { t } from '../../strings.ts'
import { Button, messageFor, Section } from '../../ui/basics.tsx'

const s = t.setup

/** How the partner gets in without anybody else knowing their password. */
export function Invite({ partner, beforeLeaving }: { partner: string; beforeLeaving?: () => Promise<unknown> }) {
  const invite = useMutation({ mutationFn: () => api.post<InviteDto>('/setup/invite') })
  const logout = useLogout('/join')
  const { data: me } = useQuery(meQuery)
  const handOver = async (code: string) => {
    await beforeLeaving?.()
    carryCode(code)
    logout.mutate()
  }
  return (
    <Section title={s.inviteTitle(partner)}>
      <p className="max-w-xl text-quiet">{s.inviteBody(partner)}</p>
      {invite.data ? (
        <div className="mt-5 animate-enter border-l-4 border-green pl-4 md:pl-6">
          <p data-testid="code" className="text-title font-semibold tracking-wide tabular-nums">{invite.data.code}</p>
          <p className="mt-1 max-w-xl text-quiet">{(me?.server ? s.codeHowServer : s.codeHow)(partner, invite.data.days)}</p>
          {!me?.server && <Button className="mt-4" disabled={logout.isPending} onClick={() => void handOver(invite.data.code)}>{s.handOver(partner)}</Button>}
        </div>
      ) : (
        <Button className="mt-5" disabled={invite.isPending} onClick={() => invite.mutate()}>{s.makeCode(partner)}</Button>
      )}
      {invite.isError && <p role="alert" className="mt-3 text-red">{messageFor(invite.error)}</p>}
    </Section>
  )
}
