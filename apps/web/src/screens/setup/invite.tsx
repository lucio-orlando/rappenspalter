import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { InviteDto } from '@rappen/core'
import { useState } from 'react'
import { api, ApiError } from '../../lib/api.ts'
import { meQuery } from '../../lib/queries.ts'
import { carryCode, useLogout } from '../../lib/session.ts'
import { dayYear, t } from '../../strings.ts'
import { Button, messageFor, Section } from '../../ui/basics.tsx'
import { Dialog } from '../../ui/dialog.tsx'
import { useToast } from '../../ui/toast.tsx'
import { type Proof, Prove } from '../prove.tsx'

const s = t.setup

/** How the partner gets in without anybody else knowing their password. */
export function Invite({ partner, beforeLeaving }: { partner: string; beforeLeaving?: () => Promise<unknown> }) {
  const client = useQueryClient()
  const toast = useToast()
  const refresh = () => client.invalidateQueries({ queryKey: meQuery.queryKey })
  // Right after a login it goes without. Otherwise the server asks for the password first.
  const [asks, setAsks] = useState(false)
  const invite = useMutation({
    mutationFn: (proof: Proof | undefined) => api.post<InviteDto>('/setup/invite', proof ?? {}),
    onSuccess: () => { setAsks(false); void refresh() },
    onError: (error) => { if (error instanceof ApiError && error.code === 'proof-needed') setAsks(true) },
  })
  const withdraw = useMutation({ mutationFn: () => api.delete('/setup/invite'), onSuccess: () => { invite.reset(); toast.say(s.withdrawn) }, onError: toast.fail, onSettled: refresh })
  const close = () => { setAsks(false); invite.reset() }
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
        <>
          {me?.inviteUntil && <p className="mt-4 max-w-xl">{s.openCode(partner, dayYear(me.inviteUntil.slice(0, 10)))}</p>}
          <Button className="mt-5" disabled={invite.isPending} onClick={() => invite.mutate(undefined)}>{me?.inviteUntil ? s.newCode : s.makeCode(partner)}</Button>
        </>
      )}
      {me?.inviteUntil && <Button kind="quiet" className="mt-3 ml-0" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>{s.withdraw}</Button>}
      <Dialog open={asks} onClose={close} title={s.makeCode(partner)}>
        <Prove needsCode={me?.secondStep ?? false} busy={invite.isPending} error={invite.error instanceof ApiError && invite.error.code === 'proof-needed' ? null : invite.error} onProof={invite.mutate} />
      </Dialog>
      {invite.isError && !asks && <p role="alert" className="mt-3 text-red">{messageFor(invite.error)}</p>}
    </Section>
  )
}
