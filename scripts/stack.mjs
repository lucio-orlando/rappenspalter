// Starts api and web against one database. Used by the demo, the browser tests, and the screenshots.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { dropDatabase, ensureDb } from './db.mjs'
import { bin, dataDir, root, run, start, waitForHttp } from './lib.mjs'
import { startMailbox } from './test-mailbox.mjs'

/** One secret per checkout, so logins survive a restart. */
function sessionSecret() {
  const file = path.join(dataDir, 'session-secret')
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 })
  return readFileSync(file, 'utf8')
}

/** A demo lets everybody in without a password, so whoever wants one has to say so. */
export const DEMO = { DEMO_MODE: 'true' }
export const apiEnv = (databaseUrl, extra = {}) => ({ DATABASE_URL: databaseUrl, DEMO_MODE: 'false', SESSION_SECRET: sessionSecret(), ...extra })

export function migrate(databaseUrl) {
  run(bin('apps/api', 'prisma'), ['migrate', 'deploy'], { cwd: path.join(root, 'apps/api'), env: { DATABASE_URL: databaseUrl }, quiet: true })
}

export function seed(databaseUrl, flags = [], extra = {}) {
  return run(process.execPath, ['apps/api/dist/demo/cli.js', ...flags], { env: apiEnv(databaseUrl, { ...extra, ...DEMO }), quiet: true }).trim()
}

export async function startStack({ databaseUrl, apiPort, webPort, env = {} }) {
  const api = start(process.execPath, ['--enable-source-maps', 'apps/api/dist/main.js'], { env: { ...apiEnv(databaseUrl, env), PORT: String(apiPort) } })
  const stop = () => children.forEach((child) => child.kill('SIGTERM'))
  const children = [api]
  const crash = (name, child) => new Promise((_, reject) => child.once('exit', (code) => reject(new Error(`The ${name} stopped (code ${code}).`))))
  const apiCrash = crash('api', api)
  apiCrash.catch(() => {})
  try {
    // The web app asks the api right away, so the api comes first.
    await Promise.race([apiCrash, waitForHttp(`http://127.0.0.1:${apiPort}/api/health`)])
    const web = start(process.execPath, [path.join(root, 'apps/web/node_modules/vite/bin/vite.js'), 'preview', '--logLevel', 'warn'], {
      cwd: path.join(root, 'apps/web'),
      env: { RAPPEN_API_PORT: String(apiPort), RAPPEN_WEB_PORT: String(webPort) },
    })
    children.push(web)
    const crashed = Promise.race([apiCrash, crash('web app', web)])
    crashed.catch(() => {})
    await Promise.race([crashed, waitForHttp(`http://127.0.0.1:${webPort}/api/health`)])
    return { pids: children.map((c) => c.pid), stop, crashed }
  } catch (error) {
    stop()
    throw error
  }
}

/** What tests and screenshots call today, so they give the same result on every day of the year. */
export const TEST_TODAY = '2026-12-10'

/** A stack with its own fresh database next to the demo. */
export async function startTestStack({ name, apiPort, webPort, flags = [], empty = false }) {
  await ensureDb()
  await dropDatabase(name)
  const { url } = await ensureDb(name)
  const env = { APP_TODAY: TEST_TODAY, ...(empty ? {} : DEMO) }
  const samples = path.join(dataDir, `${name}-samples`)
  migrate(url)
  if (!empty) seed(url, ['--reset', '--samples', samples, ...flags], env)
  return { samples, webPort, ...(await startStack({ databaseUrl: url, apiPort, webPort, env })) }
}

/** What a server on the internet looks like: https in front, mail that arrives, and nobody has moved in. */
export async function startServerStack({ name, port, host = 'money.localhost' }) {
  await ensureDb()
  await dropDatabase(name)
  const { url } = await ensureDb(name)
  migrate(url)
  const mailFile = path.join(dataDir, `${name}-mails.json`)
  writeFileSync(mailFile, '[]')
  const mailbox = await startMailbox((mails) => writeFileSync(mailFile, JSON.stringify(mails)))
  const env = { APP_TODAY: TEST_TODAY, PUBLIC_URL: `https://${host}:${port}`, SETUP_CODE: 'open-sesame-2026', SMTP_URL: mailbox.url, MAIL_FROM: `Rappenspalter <app@${host}>` }
  const stack = await startStack({ databaseUrl: url, webPort: port + 1, apiPort: port + 2, env })
  const [key, cert] = ['key', 'cert'].map((kind) => path.join(dataDir, `test-${kind}.pem`))
  if (!existsSync(cert)) run('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650', '-subj', `/CN=${host}`, '-keyout', key, '-out', cert], { quiet: true })
  const front = https.createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (request, response) => {
    const inner = http.request({ host: '127.0.0.1', port: request.url.startsWith('/api') ? port + 2 : port + 1, method: request.method, path: request.url, headers: { ...request.headers, 'x-forwarded-for': request.socket.remoteAddress } }, (answer) => {
      response.writeHead(answer.statusCode, answer.headers)
      answer.pipe(response)
    })
    inner.on('error', () => response.destroy())
    request.pipe(inner)
  })
  await new Promise((ready) => front.listen(port, '127.0.0.1', ready))
  return { url: env.PUBLIC_URL, databaseUrl: url, env, stop: () => { front.close(); void mailbox.stop(); stack.stop() } }
}
