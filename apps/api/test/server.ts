import { createServer, type Server } from 'node:net'
import type { AddressInfo } from 'node:net'
import request from 'supertest'
import { HEADER, startWorld, type World } from './world.js'

/** Takes mails like a real one, and keeps them. */
export async function startMailbox() {
  const mails: { to: string; text: string }[] = []
  const server: Server = createServer((socket) => {
    let to = '', data: string | null = null, rest = ''
    socket.on('error', () => null)
    socket.write('220 test\r\n')
    socket.on('data', (chunk) => {
      rest += chunk.toString()
      for (let end = rest.indexOf('\r\n'); end >= 0; end = rest.indexOf('\r\n')) {
        const line = rest.slice(0, end)
        rest = rest.slice(end + 2)
        if (data !== null) {
          if (line === '.') {
            mails.push({ to, text: decode(data) })
            data = null
            socket.write('250 ok\r\n')
          } else data += `${line}\n`
        } else if (/^RCPT TO:/i.test(line)) {
          to = /<(.*)>/.exec(line)![1]!
          socket.write('250 ok\r\n')
        } else if (/^DATA/i.test(line)) {
          data = ''
          socket.write('354 go on\r\n')
        } else if (/^QUIT/i.test(line)) socket.end('221 bye\r\n')
        else socket.write('250 ok\r\n')
      }
    })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  return { mails, url: `smtp://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((done) => server.close(done)) }
}
/** Quoted-printable or base64, as the mail program likes. */
function decode(mail: string): string {
  const [head = '', ...body] = mail.split('\n\n')
  const text = body.join('\n\n')
  if (/base64/i.test(head)) return `${head}\n\n${Buffer.from(text, 'base64').toString()}`
  const bytes = text.replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
  return `${head}\n\n${/quoted-printable/i.test(head) ? Buffer.from(bytes, 'latin1').toString() : text}`
}
export type Mailbox = Awaited<ReturnType<typeof startMailbox>>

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

/** Starts in server mode with an empty database and a mailbox. */
export async function startServer() {
  const mailbox = await startMailbox()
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
