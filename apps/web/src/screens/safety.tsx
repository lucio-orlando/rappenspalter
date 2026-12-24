import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NewSecondStepDto, SafetyDto } from '@rappen/core'
import { type FormEvent, type ReactNode, useState } from 'react'
import { api } from '../lib/api.ts'
import { meQuery, safetyQuery } from '../lib/queries.ts'
import { dayYear, t } from '../strings.ts'
import { Button, cx, ErrorNote, Field, Input, Loading, messageFor, Placeholder, ScreenTitle, Section } from '../ui/basics.tsx'
import { Dialog } from '../ui/dialog.tsx'
import { useToast } from '../ui/toast.tsx'
import { ChangePassword } from './change-password.tsx'
import { CodeField, RecoveryCodes, SetUp } from './second-step.tsx'

const s = t.safety
const FEW = 8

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
      <SecondStep data={data} isServer={me.server} />
      <Section title={t.login.password}><ChangePassword /></Section>
      <Devices sessions={data.sessions} />
      <Events events={data.events} />
    </div>
  )
}

type Task = 'phone' | 'codes' | 'off'
function SecondStep({ data, isServer }: { data: SafetyDto; isServer: boolean }) {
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
    <Section title={s.secondStep}>
      <p className="max-w-xl">{data.secondStep ? s.on : s.off}</p>
      {data.secondStep && <p className={cx('mt-1 max-w-xl', data.codesLeft < 3 ? 'text-ochre' : 'text-quiet')}>{s.codesLeft(data.codesLeft)}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={() => setTask('phone')}>{data.secondStep ? s.newPhone : s.setUp}</Button>
        {data.secondStep && <Button onClick={() => setTask('codes')}>{s.newCodes}</Button>}
        {data.secondStep && !isServer && <Button kind="quiet" className="mx-0" onClick={() => setTask('off')}>{s.turnOff}</Button>}
      </div>
      <Dialog open={task !== null} onClose={hasCodes ? null : done} title={task === 'codes' ? s.newCodes : task === 'off' ? s.turnOff : data.secondStep ? s.newPhone : s.setUp}>
        {task && <Change key={task} task={task} needsCode={data.secondStep} onCodes={() => setHasCodes(true)} onDone={done} />}
      </Dialog>
    </Section>
  )
}

/** First the proof that it is really them, then what they came for. */
function Change({ task, needsCode, onCodes, onDone }: { task: Task; needsCode: boolean; onCodes: () => void; onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const prove = useMutation({
    mutationFn: async (): Promise<ReactNode> => {
      const proof = { password, code }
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
  const submit = (event: FormEvent) => {
    event.preventDefault()
    prove.mutate()
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-4">
      <p className="text-quiet">{task === 'off' ? s.offBody : needsCode ? s.prove : t.secondStep.needsApp}</p>
      <Field label={t.household.currentPassword}>{(id) => <Input id={id} type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />}</Field>
      {needsCode && <CodeField value={code} onChange={setCode} label={s.codeOrRecovery} />}
      {prove.isError && <p role="alert" className="text-red">{messageFor(prove.error)}</p>}
      <Button type="submit" kind={task === 'off' ? 'danger' : 'primary'} disabled={prove.isPending} className="justify-self-start">{task === 'off' ? s.turnOff : t.setup.next}</Button>
    </form>
  )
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
  return (
    <Section title={s.devices}>
      <ul className="border-t border-rule">
        {sessions.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-rule py-3">
            <div className="min-w-0">
              <p className="font-semibold break-words">{x.device}{x.here && <span className="font-normal text-green"> ({s.here})</span>}</p>
              <p className="text-small break-words text-quiet">{s.since(when(x.since), x.address)}</p>
            </div>
            {!x.here && <Button kind="quiet" className="mx-0" disabled={end.isPending} aria-label={s.endOne(x.device)} onClick={() => end.mutate(x.id)}>{s.end}</Button>}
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
