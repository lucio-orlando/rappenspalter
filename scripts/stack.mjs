// Starts api and web against one database. Used by the demo, the browser tests, and the screenshots.
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { dropDatabase, ensureDb } from './db.mjs'
import { bin, dataDir, root, run, start, waitForHttp } from './lib.mjs'

/** One secret per checkout, so logins survive a restart. */
function sessionSecret() {
  const file = path.join(dataDir, 'session-secret')
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 })
  return readFileSync(file, 'utf8')
}

export const apiEnv = (databaseUrl, extra = {}) => ({ DATABASE_URL: databaseUrl, DEMO_MODE: 'true', SESSION_SECRET: sessionSecret(), ...extra })

export function migrate(databaseUrl) {
  run(bin('apps/api', 'prisma'), ['migrate', 'deploy'], { cwd: path.join(root, 'apps/api'), env: { DATABASE_URL: databaseUrl }, quiet: true })
}

export function seed(databaseUrl, flags = [], extra = {}) {
  return run(process.execPath, ['apps/api/dist/demo/cli.js', ...flags], { env: apiEnv(databaseUrl, extra), quiet: true }).trim()
}

export async function startStack({ databaseUrl, apiPort, webPort, env = {} }) {
  const api = start(process.execPath, ['--enable-source-maps', 'apps/api/dist/main.js'], { env: { ...apiEnv(databaseUrl, env), PORT: String(apiPort) } })
  const web = start(process.execPath, [path.join(root, 'apps/web/node_modules/vite/bin/vite.js'), 'preview', '--logLevel', 'warn'], {
    cwd: path.join(root, 'apps/web'),
    env: { RAPPEN_API_PORT: String(apiPort), RAPPEN_WEB_PORT: String(webPort) },
  })
  const stop = () => {
    api.kill('SIGTERM')
    web.kill('SIGTERM')
  }
  const crashed = new Promise((_, reject) => {
    for (const [name, child] of [['api', api], ['web app', web]]) child.once('exit', (code) => reject(new Error(`The ${name} stopped (code ${code}).`)))
  })
  crashed.catch(() => {})
  try {
    await Promise.race([crashed, Promise.all([waitForHttp(`http://127.0.0.1:${apiPort}/api/health`), waitForHttp(`http://127.0.0.1:${webPort}/api/health`)])])
  } catch (error) {
    stop()
    throw error
  }
  return { pids: [api.pid, web.pid], stop, crashed }
}

/** What tests and screenshots call today, so they give the same result on every day of the year. */
export const TEST_TODAY = '2026-12-10'

/** A stack with its own fresh database next to the demo. */
export async function startTestStack({ name, apiPort, webPort, flags = [] }) {
  await ensureDb()
  await dropDatabase(name)
  const { url } = await ensureDb(name)
  const env = { APP_TODAY: TEST_TODAY }
  const samples = path.join(dataDir, `${name}-samples`)
  migrate(url)
  seed(url, ['--reset', '--samples', samples, ...flags], env)
  return { samples, ...(await startStack({ databaseUrl: url, apiPort, webPort, env })) }
}
