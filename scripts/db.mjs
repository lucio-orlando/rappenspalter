// The database: Docker Compose when Docker answers, otherwise the same PostgreSQL
// version from npm binaries, kept entirely inside .data/. Nothing global is touched.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { dataDir, freePort, portIsOpen, readState, root, run, say, writeState } from './lib.mjs'

const pgData = path.join(dataDir, 'pg')
const pgLog = path.join(dataDir, 'pg.log')

const dockerAnswers = () =>
  spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 8000, stdio: 'pipe' }).status === 0

function localBinaries() {
  const store = path.join(root, 'node_modules', '.pnpm')
  const dir = existsSync(store) && readdirSync(store).find((d) => d.startsWith(`@embedded-postgres+${process.platform}`))
  if (!dir) return null
  const name = dir.split('+')[1].split('@')[0]
  return path.join(store, dir, 'node_modules', '@embedded-postgres', name, 'native', 'bin')
}

const compose = (args, port) =>
  run('docker', ['compose', ...args], { env: { RAPPEN_DB_PORT: String(port) }, quiet: true })

async function startDocker(port) {
  compose(['up', '-d', '--wait'], port)
}

function startLocal(port) {
  const binDir = localBinaries()
  if (!binDir) throw new Error('Docker does not answer and no local PostgreSQL binaries exist for this platform.')
  if (!existsSync(path.join(pgData, 'PG_VERSION'))) {
    const pw = path.join(dataDir, 'pgpass')
    writeFileSync(pw, 'rappen', { mode: 0o600 })
    run(path.join(binDir, 'initdb'), ['-D', pgData, '-U', 'rappen', '-A', 'scram-sha-256', `--pwfile=${pw}`, '-E', 'UTF8', '--locale=C'], { quiet: true })
    rmSync(pw)
  }
  // stdio must be ignored: the server inherits it and would keep our pipes open for ever.
  const started = spawnSync(
    path.join(binDir, 'pg_ctl'),
    ['start', '-w', '-D', pgData, '-l', pgLog, '-o', `-p ${port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=''`],
    { stdio: 'ignore' },
  )
  if (started.status !== 0) throw new Error(`Local PostgreSQL did not start, see ${pgLog}`)
}

const urlFor = (port, name) => `postgresql://rappen:rappen@127.0.0.1:${port}/${name}`

async function pgClient(port, database) {
  const { default: pg } = await import(
    pathToFileURL(createRequire(path.join(root, 'apps/api/package.json')).resolve('pg')).href
  )
  const client = new pg.Client({ connectionString: urlFor(port, database) })
  await client.connect()
  return client
}

/** Is the database on this port really ours? */
async function isOurs(port) {
  if (!port || !(await portIsOpen(port))) return false
  try {
    await (await pgClient(port, 'postgres')).end()
    return true
  } catch {
    return false
  }
}

async function ensureDatabase(port, name) {
  const client = await pgClient(port, 'postgres')
  try {
    const { rowCount } = await client.query('select 1 from pg_database where datname = $1', [name])
    if (!rowCount) await client.query(`create database "${name}"`)
  } finally {
    await client.end()
  }
}

/** The database of `pnpm start`: real people and real money. */
export const HOME_DB = 'rappenspalter_home'

export async function ensureDb(name = 'rappenspalter') {
  let { dbPort, dbMode } = readState()
  if (!(await isOurs(dbPort))) {
    // Stay with the mode that already holds data, unless RAPPEN_DB says otherwise.
    const wanted = process.env.RAPPEN_DB ?? dbMode
    const useDocker = wanted !== 'local' && dockerAnswers()
    if (wanted === 'docker' && !useDocker) {
      throw new Error('Your data is in the Docker database, but Docker does not answer. Start Docker and try again.\n  Or run RAPPEN_DB=local pnpm demo for a separate local database.')
    }
    dbPort = await freePort(Number(process.env.RAPPEN_DB_PORT ?? 4712))
    if (useDocker) {
      say('Starting PostgreSQL in Docker …')
      await startDocker(dbPort)
      dbMode = 'docker'
    } else {
      say(wanted === 'local' ? 'Starting local PostgreSQL …' : 'Docker does not answer, starting local PostgreSQL from node_modules …')
      startLocal(dbPort)
      dbMode = 'local'
    }
    writeState({ dbPort, dbMode })
  }
  await ensureDatabase(dbPort, name)
  return { url: urlFor(dbPort, name), mode: dbMode, port: dbPort }
}

export async function dropDatabase(name) {
  const { dbPort } = readState()
  const client = await pgClient(dbPort, 'postgres')
  try {
    await client.query(`drop database if exists "${name}" with (force)`)
  } finally {
    await client.end()
  }
}

export function stopDb({ destroy = false } = {}) {
  const { dbMode, dbPort } = readState()
  if (dbMode === 'docker') compose(destroy ? ['down', '-v'] : ['stop'], dbPort ?? 4712)
  if (existsSync(path.join(pgData, 'postmaster.pid'))) {
    spawnSync(path.join(localBinaries(), 'pg_ctl'), ['stop', '-w', '-m', 'fast', '-D', pgData], { stdio: 'ignore' })
  }
  if (destroy) rmSync(dataDir, { recursive: true, force: true })
}

/** Everything but your own household: the demo, and what tests and screenshots left behind. */
async function destroyAllButHome() {
  const { port } = await ensureDb('postgres')
  const client = await pgClient(port, 'postgres')
  const { rows } = await client.query("select datname from pg_database where not datistemplate and datname not in ('postgres', $1)", [HOME_DB]).finally(() => client.end())
  for (const { datname } of rows) await dropDatabase(datname)
}

if (process.argv[1] === import.meta.filename) {
  const command = process.argv[2]
  if (command === 'stop') stopDb()
  else if (command === 'destroy' && readState().home && !process.argv.includes('--everything')) {
    await destroyAllButHome()
    say('Demo and test data are gone. Your own household is still here.')
    say('To delete that too, for good: pnpm clean --everything')
  } else if (command === 'destroy') stopDb({ destroy: true })
  else if (command === 'url') console.log((await ensureDb(process.argv[3])).url)
  else throw new Error('Use: node scripts/db.mjs stop | destroy [--everything] | url [name]')
}
