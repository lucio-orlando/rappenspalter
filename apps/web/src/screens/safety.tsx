import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MeDto, NewSecondStepDto, SafetyDto } from '@rappen/core'
import { type ReactNode, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, safetyQuery } from '../lib/queries.ts'
import { dayYear, t } from '../strings.ts'
import { Button, cx, ErrorNote, Loading, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { Setting, Settings } from '../ui/settings.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { useToast } from '../ui/toast.tsx'
import { ChangePassword } from './change-password.tsx'
import { type Proof, Prove } from './prove.tsx'
import { RecoveryCodes, SetUp } from './second-step.tsx'

const s = t.safety
const FEW = 5

/** In the time zone of the reader. */
const when = (iso: string) => {
  const at = new Date(iso), two = (n: number) => String(n).padStart(2, '0')
  const day = dayYear(`${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`)
  return `${day}, ${two(at.getHours())}:${two(at.getMinutes())}`
}

export function SafetyScreen() {
  const { data, error, refetch } = useQuery(safetyQuery)
  const { data: me } = useQuery(meQuery)
  if (error) return <ErrorNote error={error} onRetry={() => void refetch()} />
  if (!data || !me) return <Loading><Placeholder className="h-9 w-56" /><Placeholder className="mt-12 h-80 max-w-3xl" /></Loading>
  return (
    <div className="max-w-3xl">
      <ScreenTitle className="mb-10">{s.title}</ScreenTitle>
      {/* What is wrong comes first: the notice on every other page leads here. */}
      {me.backup?.late && <Backups backup={me.backup} />}
      <Login data={data} isServer={me.server} oldCodes={me.oldCodes} />
      <Devices sessions={data.sessions} />
      <Events events={data.events} />
      {me.backup && !me.backup.late && <Backups backup={me.backup} />}
    </div>
  )
}

type Task = 'phone' | 'codes' | 'off'
function Login({ data, isServer, oldCodes }: { data: SafetyDto; isServer: boolean; oldCodes: boolean }) {
  const [task, setTask] = useState<Task | null>(null)
  // These codes are shown once. A click beside the window must not take them away.
  const [hasCodes, setHasCodes] = useState(false)
  const client = useQueryClient()
  const done = () => {
    setTask(null)
    setHasCodes(false)
    void client.invalidateQueries({ queryKey: safetyQuery.queryKey })
    void client.invalidateQueries({ queryKey: meQuery.queryKey })
  }
  return (
    <Section title={s.login}>
      <Settings>
        <Setting title={t.login.password}><ChangePassword needsCode={data.secondStep} /></Setting>
        <Setting title={s.secondStep} note={data.secondStep ? s.on : s.offer}>
          {data.secondStep && !isServer && <Button kind="quiet" className="mx-0" onClick={() => setTask('off')}>{s.turnOff}</Button>}
          <Button onClick={() => setTask('phone')}>{data.secondStep ? s.newPhone : s.setUp}</Button>
        </Setting>
        {data.secondStep && (
          <Setting title={s.codes} note={<><span className={cx('block', data.codesLeft < 3 && 'text-ochre')}>{s.codesLeft(data.codesLeft)}</span>{oldCodes && <span className="block text-ochre">{s.oldCodes}</span>}</>}>
            <Button onClick={() => setTask('codes')}>{s.newCodes}</Button>
          </Setting>
        )}
      </Settings>
      <Dialog open={task !== null} onClose={hasCodes ? null : done} title={task === 'codes' ? s.newCodes : task === 'off' ? s.turnOff : data.secondStep ? s.newPhone : s.setUp}>
        {task && <Change key={task} task={task} needsCode={data.secondStep} onCodes={() => setHasCodes(true)} onDone={done} />}
      </Dialog>
    </Section>
  )
}

/** First the proof that it is really them, then what they came for. */
function Change({ task, needsCode, onCodes, onDone }: { task: Task; needsCode: boolean; onCodes: () => void; onDone: () => void }) {
  const prove = useMutation({
    mutationFn: async (proof: Proof): Promise<ReactNode> => {
      if (task === 'off') return void (await api.post('/auth/second-step/off', proof))
      if (task === 'codes') return <RecoveryCodes codes={(await api.post<{ codes: string[] }>('/auth/second-step/codes', proof)).codes} onDone={onDone} />
      const secret = await api.post<NewSecondStepDto>('/auth/second-step/start', proof)
      return <SetUp first={secret} start={() => Promise.resolve(secret)} onCodes={onCodes} onDone={onDone} />
    },
    onSuccess: (next) => {
      if (!next) onDone()
      else if (task === 'codes') onCodes()
    },
  })
  if (prove.data) return prove.data
  const isOff = task === 'off'
  return <Prove body={isOff ? s.offBody : needsCode ? s.prove : t.secondStep.needsApp} needsCode={needsCode} busy={prove.isPending} error={prove.error} onProof={prove.mutate} next={isOff ? s.turnOff : t.setup.next} danger={isOff} />
}

function Devices({ sessions }: { sessions: SafetyDto['sessions'] }) {
  const client = useQueryClient()
  const toast = useToast()
  const end = useMutation({
    mutationFn: (id: string) => api.delete(`/auth/sessions/${id}`),
    onSuccess: () => toast.say(s.ended),
    onError: toast.fail,
    onSettled: () => client.invalidateQueries({ queryKey: safetyQuery.queryKey }),
  })
  // This browser first, so that the others can be compared with it.
  const sorted = [...sessions].sort((a, b) => Number(b.here) - Number(a.here))
  return (
    <Section title={s.devices}>
      <ul className="border-t border-rule">
        {sorted.map((x) => (
          <li key={x.id} className="flex items-center justify-between gap-x-6 border-b border-rule py-3">
            <div className="min-w-0">
              <p className="font-semibold break-words">{x.device}{x.here && <span className="font-normal text-green"> ({s.here})</span>}</p>
              <p className="text-small break-words text-quiet">{s.since(when(x.since), x.address)}</p>
              <p className={cx('text-small break-words', x.seenDevice === x.device ? 'text-quiet' : 'text-ochre')}>{s.lastUsed(when(x.seenAt), x.seenDevice === x.device ? x.seenAddress : `${x.seenAddress}, ${x.seenDevice}`)}</p>
            </div>
            {!x.here && <Button kind="quiet" className="ml-0 shrink-0" disabled={end.isPending} aria-label={s.endOne(x.device)} onClick={() => end.mutate(x.id)}>{s.end}</Button>}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-small text-quiet">{s.devicesNote}</p>
    </Section>
  )
}

function Events({ events }: { events: SafetyDto['events'] }) {
  const [all, setAll] = useState(false)
  return (
    <Section title={s.events}>
      {events.length === 0 ? <p className="text-quiet">{s.noEvents}</p> : (
        <ul className="border-t border-rule">
          {events.slice(0, all ? events.length : FEW).map((e) => (
            <li key={e.id} className="gap-6 border-b border-rule py-3 md:flex md:items-baseline md:justify-between">
              <p className="font-medium">{s.kinds[e.kind]}</p>
              <p className="text-small break-words text-quiet md:text-right">{when(e.at)}, {e.device}, {e.address}</p>
            </li>
          ))}
        </ul>
      )}
      {!all && events.length > FEW && <Button kind="quiet" className="mt-2" onClick={() => setAll(true)}>{s.more(events.length - FEW)}</Button>}
      <p className="mt-3 text-small text-quiet">{s.eventsNote}</p>
    </Section>
  )
}

/** For both, because it is the money of both. The files themselves are not here. */
function Backups({ backup: { at, late } }: { backup: NonNullable<MeDto['backup']> }) {
  return (
    <Section title={s.backups}>
      <p className="max-w-xl">{at ? s.lastBackup(when(at)) : s.noBackup}</p>
      {late && <p className="mt-1 max-w-xl text-ochre">{s.backupLate}</p>}
    </Section>
  )
}
