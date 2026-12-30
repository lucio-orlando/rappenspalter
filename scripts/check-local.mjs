// Part of pnpm check:server. What somebody gets who only has Docker, and what is left when a folder is deleted.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { docker, PASSWORD, step } from './check-server-lib.mjs'
import { root } from './lib.mjs'

const APP = 'rappenspalter-app-check', DEMO = 'rappenspalter-try-check', DB = 'rappenspalter-db-check'
const PORT = 4934, DEMO_PORT = 4935, DB_PORT = 4936
const folders = []
/** The files of the last commit in a new folder, as after `git clone`. */
const clone = () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'rappen-local-'))
  folders.push(folder)
  execFileSync('sh', ['-c', `git archive HEAD | tar x -C "${folder}"`], { cwd: root })
  return folder
}
const env = (project) => ({ ...process.env, COMPOSE_PROJECT_NAME: project, RAPPEN_PORT: String(PORT), RAPPEN_DEMO_PORT: String(DEMO_PORT) })
const compose = (folder, project, args, { file = 'compose.yaml', input } = {}) => {
  const { status, stdout, stderr } = spawnSync('docker', ['compose', '-f', file, ...args], { cwd: folder, env: env(project), input, maxBuffer: 1e9, timeout: 500_000 })
  assert.equal(status, 0, `docker compose ${args.join(' ')}\n${String(stderr).slice(-3000)}`)
  return stdout
}
const ask = (port, method, where, { body, jar, host = `rappenspalter.localhost:${port}` } = {}) =>
  new Promise((resolve, reject) => {
    const data = body && JSON.stringify(body)
    const request = http.request({ agent: false, host: '127.0.0.1', port, path: where, method, headers: { Host: host, 'x-rappen': '1', ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...(jar?.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}) } }, (response) => {
      let text = ''
      for (const cookie of response.headers['set-cookie'] ?? []) jar?.set(...cookie.split(';')[0].split(/=(.*)/s).slice(0, 2))
      response.on('data', (chunk) => (text += chunk)).on('end', () => resolve({ status: response.statusCode, headers: response.headers, text, json: () => JSON.parse(text) }))
    })
    request.on('error', reject)
    request.end(data)
  })
const jar = new Map()
const api = (method, where, body) => ask(PORT, method, `/api${where}`, { body, jar })
const names = async () => (await api('GET', '/accounts')).json().map((a) => a.name).sort()
const account = (name) => api('POST', '/accounts', { name, kind: 'BANK', owner: 'me', iban: null })
const login = (password = PASSWORD) => api('POST', '/auth/login', { email: 'anna@example.com', password })

const folder = clone()
const ownDatabase = async () => {
  await step('a database from a deleted folder is found again, and one of another folder is left alone', () => {
    const start = (where) => spawnSync(process.execPath, ['scripts/db.mjs', 'url'], { cwd: where, encoding: 'utf8', env: { ...process.env, COMPOSE_PROJECT_NAME: DB, RAPPEN_DB: 'docker', RAPPEN_DB_PORT: String(DB_PORT) } })
    const newFolder = () => {
      const made = clone()
      // The packages are the same, and installing them again would only take time.
      for (const at of ['node_modules', 'apps/api/node_modules']) symlinkSync(path.join(root, at), path.join(made, at))
      return made
    }
    const works = (where) => {
      const { status, stderr } = start(where)
      assert.equal(status, 0, stderr)
    }
    const query = (text) => docker('exec', `${DB}-db-1`, 'psql', '-U', 'rappen', '-d', 'rappenspalter', '-Atc', text).trim()
    const first = newFolder()
    // On a slow computer the first start takes a while, and until it is over nobody can reach the database.
    const composeFile = path.join(first, 'scripts/db/compose.yaml')
    const slow = readFileSync(composeFile, 'utf8').replace('    healthcheck:', '    configs: [{ source: slow, target: /docker-entrypoint-initdb.d/slow.sh }]\n    healthcheck:')
    writeFileSync(composeFile, `${slow}configs:\n  slow:\n    content: sleep 5\n`)
    works(first)
    query('create table kept (id int)')
    const second = newFolder()
    const refused = start(second)
    assert.notEqual(refused.status, 0)
    assert.match(refused.stderr, new RegExp(`belongs to[^]*${path.basename(first)}`))
    // Nothing changed for the first one.
    works(first)
    rmSync(first, { recursive: true, force: true })
    const found = start(second)
    assert.equal(found.status, 0, found.stderr)
    assert.match(found.stderr, /earlier folder/)
    assert.equal(query("select to_regclass('kept') is not null"), 't')
    works(second)
  })
}
const demo = async () => {
  await step('the demo starts with one command', async () => {
    compose(folder, DEMO, ['up', '-d', '--wait'], { file: 'compose.demo.yaml' })
    const guest = new Map()
    assert.equal((await ask(DEMO_PORT, 'POST', '/api/auth/demo', { body: { email: 'lea@example.com' }, jar: guest })).status, 204)
    assert.ok((await ask(DEMO_PORT, 'GET', '/api/accounts', { jar: guest })).json().length > 1)
  })
}
const app = async () => {
  await step('docker compose up brings the whole app, with nothing else installed', async () => {
    compose(folder, APP, ['up', '-d', '--wait'])
    const page = await ask(PORT, 'GET', '/some/page')
    assert.equal(page.status, 200)
    const [, own] = /'Content-Security-Policy':\s*"([^"]+)"/.exec(readFileSync(path.join(root, 'apps/web/vite.config.ts'), 'utf8'))
    assert.equal(page.headers['content-security-policy'], own)
    assert.deepEqual([(await api('GET', '/auth/options')).json().fresh, (await api('GET', '/auth/options')).json().server], [true, false])
  })
  await step('only this computer reaches it, and only under its own name', async () => {
    // Docker on Linux also names ports that are only open between the containers. Those have no arrow.
    const ports = docker('ps', '--filter', `label=com.docker.compose.project=${APP}`, '--format', '{{.Names}}, {{.Ports}}').split('\n')
      .flatMap((line) => line.split(', ').slice(1).filter((port) => port.includes('->')).map((port) => `${line.split(', ')[0]} ${port}`))
    assert.deepEqual(ports, [`${APP}-web-1 127.0.0.1:${PORT}->8080/tcp`])
    const other = await ask(PORT, 'GET', '/login', { host: `localhost:${PORT}` })
    assert.deepEqual([other.status, other.headers.location], [307, `http://rappenspalter.localhost:${PORT}/login`])
    assert.equal((await ask(PORT, 'GET', '/api/auth/options', { host: 'evil.example' })).status, 403)
  })
  await step('its secrets are made on this computer, and stay when it starts again', async () => {
    const secrets = () => docker('exec', `${APP}-db-1`, 'cat', '/secrets/db', '/secrets/session')
    const before = secrets()
    assert.match(before, /^[0-9a-f]{112,}$/)
    assert.equal((await api('POST', '/setup', { name: 'Anna', email: 'anna@example.com', password: PASSWORD, partnerName: 'Ben', setupCode: '' })).status, 204)
    assert.equal((await account('Before')).status, 201)
    compose(folder, APP, ['down'])
    compose(folder, APP, ['up', '-d', '--wait'])
    assert.equal(secrets(), before)
    // The login from before still counts.
    assert.deepEqual(await names(), ['Before'])
  })
  await step('a backup is one file and comes back, also in place of what is there', async () => {
    const dump = compose(folder, APP, ['run', '--rm', '-T', 'backup'])
    assert.equal(dump.subarray(0, 5).toString(), 'PGDMP')
    assert.equal((await account('After')).status, 201)
    const broken = spawnSync('docker', ['compose', 'run', '--rm', '-T', 'restore'], { cwd: folder, env: env(APP), input: dump.subarray(0, 2000), encoding: 'utf8' })
    assert.notEqual(broken.status, 0)
    assert.match(broken.stderr, /Nothing was changed/)
    assert.deepEqual(await names(), ['After', 'Before'])
    compose(folder, APP, ['run', '--rm', '-T', 'restore'], { input: dump })
    compose(folder, APP, ['up', '-d', '--wait'])
    assert.equal((await api('GET', '/accounts')).status, 401)
    assert.equal((await login()).status, 204)
    assert.deepEqual(await names(), ['Before'])
  })
  await step('a forgotten password has a way out', async () => {
    const out = compose(folder, APP, ['exec', '-T', 'api', 'reset-password', 'anna@example.com']).toString()
    const [, token] = new RegExp(`http://rappenspalter\\.localhost:${PORT}/reset#([\\w-]+)`).exec(out)
    assert.equal((await api('POST', '/auth/reset', { token, password: `${PASSWORD}!` })).status, 204)
    assert.equal((await login(`${PASSWORD}!`)).status, 204)
  })
}

const down = (project, file) => spawnSync('docker', ['compose', '-p', project, '-f', file, 'down', '-v', '--rmi', 'local', '--remove-orphans'], { cwd: folder, stdio: 'ignore' })
try {
  for (const project of [APP, DEMO, DB]) assert.equal(docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`), '', 'something from an earlier check is still there')
  const results = await Promise.allSettled([ownDatabase(), app().then(demo)])
  for (const { reason } of results) if (reason) throw reason
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  down(APP, 'compose.yaml')
  down(DEMO, 'compose.demo.yaml')
  down(DB, 'scripts/db/compose.yaml')
  for (const made of folders) rmSync(made, { recursive: true, force: true })
}
