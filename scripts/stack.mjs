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
  const env = { APP_TODAY: TEST_TODAY, ...(empty ? { DEMO_MODE: 'false' } : {}) }
  const samples = path.join(dataDir, `${name}-samples`)
  migrate(url)
  if (!empty) seed(url, ['--reset', '--samples', samples, ...flags], env)
  return { samples, webPort, ...(await startStack({ databaseUrl: url, apiPort, webPort, env })) }
}
