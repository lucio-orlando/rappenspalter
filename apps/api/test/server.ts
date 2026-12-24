import request from 'supertest'
import { HEADER, startWorld, type World } from './world.js'

export const SERVER = { PUBLIC_URL: 'https://money.example', DEMO_MODE: 'false', SETUP_CODE: 'open-sesame-2026', SESSION_SECRET: '9f2c41d87be0635aa1c47e90d3b86f52e7180cb4', MAIL_FROM: 'Rappenspalter <app@money.example>' }
export const GOOD = 'violet tractor sings 88 waltzes', BETTER = 'nineteen quiet lamps under Bern'

export function withEnv(values: Record<string, string>) {
  const before = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]))
  Object.assign(process.env, values)
  return () => {
    for (const [key, value] of Object.entries(before)) if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

/** One browser: keeps its cookies like a real one. */
export function browser(world: World, { address = '203.0.113.7', agent = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0' } = {}) {
  const jar = new Map<string, string>()
  const call = async (method: 'get' | 'post' | 'put' | 'delete', path: string, body?: object, extra: Record<string, string> = {}) => {
    const response = await request(world.server)[method](`/api${path}`)
      .set({ ...HEADER, Host: 'money.example', 'X-Forwarded-For': address, 'User-Agent': agent, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...extra })
      .send(body)
    for (const line of (response.headers['set-cookie'] as unknown as string[] | undefined) ?? []) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line)!
      if (value) jar.set(name!, value)
      else jar.delete(name!)
    }
    return response as { status: number; body: any; headers: Record<string, any> }
  }
  return {
    jar,
    get: (path: string, extra?: Record<string, string>) => call('get', path, undefined, extra),
    post: (path: string, body: object = {}, extra?: Record<string, string>) => call('post', path, body, extra),
    put: (path: string, body: object = {}) => call('put', path, body),
    delete: (path: string, body: object = {}) => call('delete', path, body),
    login: (password: string, email = 'anna@example.com', stay = false) => call('post', '/auth/login', { email, password, stay }),
  }
}
export type Browser = ReturnType<typeof browser>

interface Mailbox { mails: { to: string; text: string }[]; url: string; stop: () => Promise<unknown> }
/** Starts in server mode with an empty database and a mailbox. */
export async function startServer() {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore plain JavaScript, shared with the browser tests
  const { startMailbox } = await import('../../../scripts/test-mailbox.mjs')
  const mailbox: Mailbox = await startMailbox()
  const restore = withEnv({ ...SERVER, SMTP_URL: mailbox.url })
  const world = await startWorld(false).catch((error: unknown) => { restore(); throw error })
  return { world, mailbox, stop: async () => { await world.stop(); await mailbox.stop(); restore() } }
}

/** Anna has set the server up and has her second step. */
export async function annaMovesIn(world: World) {
  const { codeAt } = await import('../src/auth/totp.js')
  const { clearAll } = await import('../src/demo/seed.js')
  await clearAll(world.prisma)
  await world.forgetTries()
  const anna = browser(world)
  await anna.post('/setup', { name: 'Anna', email: 'anna@example.com', password: GOOD, partnerName: 'Ben', setupCode: SERVER.SETUP_CODE })
  const { key } = (await anna.post('/auth/second-step/start')).body as { key: string }
  // Every code works once, so each one is of the next half minute.
  let ahead = -30_000
  const code = () => codeAt(key, Date.now() + ahead)
  const { codes } = (await anna.post('/auth/second-step/confirm', { code: code() })).body as { codes: string[] }
  const nextCode = () => { ahead += 30_000; return code() }
  return { anna, key, codes, nextCode }
}

export const until = async (check: () => boolean) => {
  for (let i = 0; i < 200 && !check(); i++) await new Promise((r) => setTimeout(r, 25))
  if (!check()) throw new Error('Waited for nothing')
}
