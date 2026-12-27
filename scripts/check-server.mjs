// pnpm check:server: puts the server package together in a folder of its own, with Docker, and treats it like the internet would.
// Invented data only. Everything it starts has the project name below, and is removed at the end.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { portIsOpen, root } from './lib.mjs'

const PROJECT = 'rappenspalter-check', HTTPS = 4943, HTTP = 4980, INSIDE = 4988
const HOST = `money.localhost:${HTTPS}`
const PASSWORD = 'violet tractor sings 88 waltzes'
const { codeAt } = await import(path.join(root, 'apps/api/dist/auth/totp.js'))

const folder = mkdtempSync(path.join(tmpdir(), 'rappen-server-'))
const inFolder = (...parts) => path.join(folder, 'server', ...parts)
const rappen = (...args) => {
  const { status, stdout, stderr } = spawnSync(inFolder('rappen'), args, { cwd: folder, encoding: 'utf8', timeout: 400_000 })
  return { ok: status === 0, out: stdout + stderr }
}
const must = (...args) => {
  const { ok, out } = rappen(...args)
  assert.ok(ok, `rappen ${args.join(' ')}\n${out.slice(-3000)}`)
  return out
}
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' })
const step = async (name, work) => {
  const from = Date.now()
  await work()
  console.log(`  ok  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`)
}

/** Speaks to the server like a browser. */
function ask(method, url, { body, headers = {}, jar } = {}) {
  const { protocol, port, pathname } = new URL(url)
  const data = body && JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const request = (protocol === 'https:' ? https : http).request(
      { agent: false, host: '127.0.0.1', port, path: pathname, method, servername: 'money.localhost', rejectUnauthorized: false, headers: { Host: HOST, 'x-rappen': '1', ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}), ...(jar?.size ? { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...headers } },
      (response) => {
        let text = ''
        for (const cookie of response.headers['set-cookie'] ?? []) jar?.set(...cookie.split(';')[0].split(/=(.*)/s).slice(0, 2))
        response.on('data', (chunk) => (text += chunk)).on('end', () => resolve({ status: response.statusCode, headers: response.headers, text, json: () => JSON.parse(text) }))
      },
    )
    request.on('error', reject)
    request.end(data)
  })
}
const site = `https://${HOST}`
const jar = new Map()
const api = (method, where, body, more = {}) => ask(method, `${site}/api${where}`, { body, jar, ...more })
let key = '', used = 0
const phone = async () => {
  const step = Math.max(Math.floor(Date.now() / 30_000) - 1, used + 1)
  while (step > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 500))
  used = step
  return codeAt(key, step * 30_000)
}
const login = async (more) => {
  assert.equal((await api('POST', '/auth/login', { email: 'anna@example.com', password: PASSWORD }, more)).status, 204)
  assert.equal((await api('POST', '/auth/code', { code: await phone() }, more)).status, 204)
}
const accounts = async () => (await api('GET', '/accounts')).json().map((a) => a.name).sort()
const psql = (query, role = 'rappen') => spawnSync('docker', ['exec', `${PROJECT}-db-1`, 'psql', '-U', role, '-d', 'rappenspalter', '-Atc', query], { encoding: 'utf8' })

const change = (from, to) => writeFileSync(inFolder('.env'), readFileSync(inFolder('.env'), 'utf8').replace(from, to), { mode: 0o600 })
// The backup script alone, at the same time. It has containers of its own.
const backupScript = promisify(execFile)(process.execPath, [path.join(root, 'scripts/check-backup.mjs')]).then(({ stdout }) => ({ stdout }), (error) => ({ error }))
try {
  assert.equal(docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${PROJECT}`), '', 'something from an earlier check is still there')
  execFileSync('sh', ['-c', `git archive HEAD | tar x -C "${folder}"`], { cwd: root })

  await step('setup makes safe settings, once', () => {
    must('setup', HOST)
    const env = readFileSync(inFolder('.env'), 'utf8')
    assert.equal(statSync(inFolder('.env')).mode & 0o077, 0)
    assert.equal(statSync(inFolder('backup-key.txt')).mode & 0o077, 0)
    assert.match(readFileSync(inFolder('backup-key.txt'), 'utf8'), /AGE-SECRET-KEY-/)
    assert.doesNotMatch(env, /AGE-SECRET-KEY-/)
    assert.equal(rappen('setup', HOST).ok, false)
    assert.equal(readFileSync(inFolder('.env'), 'utf8'), env)
    appendFileSync(inFolder('.env'), `PROJECT=${PROJECT}\nHTTP_PORT=${HTTP}\nHTTPS_PORT=${HTTPS}\n`)
  })
  await step('everything starts', () => must('start'))

  await step('the outside sees https, strict rules, and nothing else', async () => {
    const plain = await ask('GET', `http://127.0.0.1:${HTTP}/login`, { headers: { Host: 'money.localhost' } })
    assert.deepEqual([plain.status, plain.headers.location.startsWith('https://money.localhost')], [308, true])
    const page = await ask('GET', `${site}/some/page`)
    assert.equal(page.status, 200)
    assert.match(page.headers['content-security-policy'], /default-src 'self'.*frame-ancestors 'none'/)
    assert.match(page.headers['strict-transport-security'], /max-age=31536000/)
    const script = await ask('GET', site + /\/assets\/[^"]+\.js/.exec(page.text)[0])
    assert.match(script.headers['cache-control'], /immutable/)
    const answer = await api('GET', '/auth/options')
    assert.deepEqual([answer.json().fresh, answer.json().server, answer.headers['cache-control']], [true, true, 'no-store'])
    // The same rules as on the own computer.
    const [, own] = /'Content-Security-Policy':\s*"([^"]+)"/.exec(readFileSync(path.join(root, 'apps/web/vite.config.ts'), 'utf8'))
    assert.equal(page.headers['content-security-policy'], own)
    const ports = docker('ps', '--filter', `label=com.docker.compose.project=${PROJECT}`, '--format', '{{.Names}} {{.Ports}}').split('\n').filter((line) => line.includes('->'))
    assert.deepEqual(ports.map((line) => line.split(' ')[0]), [`${PROJECT}-web-1`])
  })

  await step('containers have no root, no rights, and no way to change themselves', () => {
    const user = docker('exec', `${PROJECT}-api-1`, 'id', '-un').trim()
    assert.equal(user, 'node')
    assert.notEqual(spawnSync('docker', ['exec', `${PROJECT}-api-1`, 'touch', '/app/x']).status, 0)
    assert.match(psql('drop table "User"', 'rappen_app').stderr, /must be owner/)
    assert.match(psql('create table x (id int)', 'rappen_app').stderr, /permission denied/)
    assert.equal(psql('select count(*) from "User"', 'rappen_app').stdout.trim(), '0')
    // Neither data nor secrets end up in an image.
    assert.equal(docker('run', '--rm', '--entrypoint', 'sh', `${PROJECT}-migrate`, '-c', 'find /app -type f -not -path "*/node_modules/*" \\( -path "*/.data/*" -o -name ".env*" -o -name "*.age" -o -name "backup-key*" \\)'), '')
  })

  await step('a stranger cannot move in, Anna can', async () => {
    const anna = { name: 'Anna', email: 'anna@example.com', password: PASSWORD, partnerName: 'Ben' }
    assert.equal((await api('POST', '/setup', { ...anna, setupCode: 'guess' })).json().code, 'setup-code-wrong')
    const [, setupCode] = /^SETUP_CODE=(.*)$/m.exec(readFileSync(inFolder('.env'), 'utf8'))
    assert.equal((await api('POST', '/setup', { ...anna, setupCode })).status, 204)
    assert.equal((await api('GET', '/accounts')).status, 401)
    key = (await api('POST', '/auth/second-step/start', {})).json().key
    assert.equal((await api('POST', '/auth/second-step/confirm', { code: await phone() })).json().codes.length, 10)
    assert.equal((await api('POST', '/accounts', { name: 'Before', kind: 'BANK', owner: 'me', iban: null })).status, 201)
    assert.deepEqual(await accounts(), ['Before'])
  })

  await step('made up addresses do not get around the limit', async () => {
    psql('delete from "LoginTries"')
    const tries = []
    for (let i = 0; i < 31; i++) tries.push((await ask('POST', `${site}/api/auth/login`, { body: { email: `nobody${i}@example.com`, password: 'wrong' }, headers: { 'X-Forwarded-For': `198.51.100.${i}` } })).status)
    assert.deepEqual([tries.slice(0, 30).every((s) => s === 401), tries[30]], [true, 429])
    psql('delete from "LoginTries"')
  })

  await step('a backup is encrypted, and brings back what was lost', async () => {
    must('backup')
    const [file] = readdirSync(inFolder('backups')).filter((f) => f.endsWith('.age')).sort().reverse()
    const bytes = readFileSync(inFolder('backups', file))
    assert.equal(bytes.subarray(0, 21).toString(), 'age-encryption.org/v1')
    assert.equal(bytes.includes('anna@example.com'), false)
    renameSync(inFolder('backup-key.txt'), path.join(folder, 'key.txt'))
    assert.equal((await api('POST', '/accounts', { name: 'After', kind: 'BANK', owner: 'me', iban: null })).status, 201)
    writeFileSync(path.join(folder, 'other.txt'), docker('run', '--rm', '--network', 'none', 'rappenspalter-backup-tool', 'new-key'), { mode: 0o600 })
    assert.equal(rappen('restore', `server/backups/${file}`, 'other.txt').ok, false)
    writeFileSync(path.join(folder, 'broken.age'), bytes.subarray(0, bytes.length - 200))
    assert.equal(rappen('restore', 'broken.age', 'key.txt').ok, false)
    assert.deepEqual(await accounts(), ['After', 'Before'])
    // Somebody looks into the database with another program while it is replaced.
    const other = spawn('docker', ['exec', `${PROJECT}-db-1`, 'psql', '-U', 'rappen', '-d', 'rappenspalter', '-c', 'select pg_sleep(120)'], { stdio: 'ignore' })
    await new Promise((r) => setTimeout(r, 1000))
    assert.match(must('restore', `server/backups/${file}`, 'key.txt'), /take the key away/)
    other.kill()
    assert.equal((await api('GET', '/accounts')).status, 401)
    await login()
    assert.deepEqual(await accounts(), ['Before'])
    // The app still has its small role in the new database, also for new rows.
    assert.equal((await api('POST', '/accounts', { name: 'Again', kind: 'BANK', owner: 'me', iban: null })).status, 201)
    assert.match(psql('drop table "User"', 'rappen_app').stderr, /must be owner/)
    assert.equal(psql("select count(*) from pg_database where datname like 'before%'").stdout.trim(), '1')
    docker('stop', `${PROJECT}-db-1`)
    const failed = rappen('forget-before')
    docker('start', `${PROJECT}-db-1`)
    assert.deepEqual([failed.ok, /Nothing was deleted/.test(failed.out)], [false, true])
    for (let i = 0; i < 60 && psql('select 1').status !== 0; i++) await new Promise((r) => setTimeout(r, 500))
    must('forget-before')
    assert.equal(psql("select count(*) from pg_database where datname like 'before%'").stdout.trim(), '0')
  })

  await step('a new version makes a backup before it changes anything, and stops without one', async () => {
    const api1 = () => docker('inspect', '-f', '{{.Id}}', `${PROJECT}-api-1`)
    const running = api1(), [good] = /^BACKUP_TO=.*$/m.exec(readFileSync(inFolder('.env'), 'utf8'))
    // The new version has a migration.
    const added = 'apps/api/prisma/migrations/29990101000000_check'
    mkdirSync(path.join(folder, added))
    writeFileSync(path.join(folder, added, 'migration.sql'), 'create table "CheckOnly" (id int);')
    const isThere = () => psql(`select to_regclass('public."CheckOnly"') is not null`).stdout.trim()
    change(good, 'BACKUP_TO=age1wrong')
    for (const command of ['update', 'start']) {
      const stopped = rappen(command)
      assert.deepEqual([command, stopped.ok, /Nothing was changed/.test(stopped.out), isThere(), api1() === running], [command, false, true, 'f', true])
    }
    change('BACKUP_TO=age1wrong', good)
    assert.match(must('start'), /A backup first[^]*Backup: rappenspalter-/)
    assert.equal(isThere(), 't')
    // Nothing is waiting now.
    assert.doesNotMatch(must('start'), /A backup first/)
    assert.match(must('update'), /A backup first[^]*Backup: rappenspalter-/)
    change(good, 'BACKUP_TO=age1wrong')
    assert.doesNotMatch(must('update', '--without-backup'), /A backup first/)
    change('BACKUP_TO=age1wrong', good)
    must('start')
    psql('drop table "CheckOnly"')
  })

  await step('an opened backup never lies on the disk', () => {
    const script = readFileSync(inFolder('rappen'), 'utf8') + readFileSync(inFolder('backup.sh'), 'utf8')
    assert.doesNotMatch(script, />\s*"?\$tmp\/dump/)
  })

  await step('the app knows when the last good backup was made', async () => {
    must('backup')
    const { backup } = (await api('GET', '/auth/me')).json()
    assert.deepEqual([backup.late, Date.now() - Date.parse(backup.at) < 60_000], [false, true])
    // And it cannot reach the files.
    assert.doesNotMatch(docker('inspect', '-f', '{{json .Mounts}}', `${PROJECT}-api-1`), /backups/)
  })

  await step('the commands for a lost password and a lost phone work', async () => {
    const [, token] = /https:\/\/money\.localhost:4943\/reset#([\w-]+)/.exec(must('reset-link', 'anna@example.com'))
    assert.equal((await api('POST', '/auth/reset', { token, password: `${PASSWORD}!` })).status, 204)
    assert.equal((await api('POST', '/auth/reset', { token, password: PASSWORD })).json().code, 'link-wrong')
    const [, second] = /reset#([\w-]+)/.exec(must('reset-link', 'anna@example.com'))
    assert.equal((await api('POST', '/auth/reset', { token: second, password: PASSWORD })).status, 204)
  })

  await step('a household from a computer moves in, and has to set up its phone here', async () => {
    writeFileSync(path.join(folder, 'my-household.dump'), execFileSync('docker', ['exec', `${PROJECT}-db-1`, 'pg_dump', '-U', 'rappen', '--format=custom', 'rappenspalter'], { maxBuffer: 1e9 }), { mode: 0o600 })
    must('restore', 'my-household.dump')
    assert.equal((await api('POST', '/auth/login', { email: 'anna@example.com', password: PASSWORD })).status, 204)
    assert.equal((await api('GET', '/auth/session')).json().next, 'second-step')
    key = (await api('POST', '/auth/second-step/start', {})).json().key
    used = 0
    assert.equal((await api('POST', '/auth/second-step/confirm', { code: await phone() })).status, 200)
    assert.deepEqual(await accounts(), ['Again', 'Before'])
  })

  await step('logs name nobody', () => {
    const logs = must('logs')
    assert.doesNotMatch(logs, /anna@|violet|Before|Again/)
  })

  await step('it also works behind another proxy, with the address that one saw', async () => {
    writeFileSync(inFolder('.env'), readFileSync(inFolder('.env'), 'utf8').replace('BEHIND_PROXY=no', 'BEHIND_PROXY=yes').replace('APP_PORT=8080', `APP_PORT=${INSIDE}`), { mode: 0o600 })
    must('update')
    assert.equal(await portIsOpen(HTTPS), false)
    const through = (method, where, body, seen) => ask(method, `http://127.0.0.1:${INSIDE}/api${where}`, { body, jar, headers: { 'X-Forwarded-For': seen } })
    assert.equal((await through('POST', '/auth/login', { email: 'anna@example.com', password: PASSWORD }, '6.6.6.6, 203.0.113.9')).status, 204)
    assert.equal((await through('POST', '/auth/code', { code: await phone() }, '6.6.6.6, 203.0.113.9')).status, 204)
    assert.equal((await through('GET', '/auth/safety', undefined, '203.0.113.9')).json().sessions[0].address, '203.0.113.9')
  })
  const { stdout, error } = await backupScript
  if (error) throw error
  process.stdout.write(stdout)
  console.log('\n  The server package works.\n')
} catch (error) {
  console.error(`\n  FAILED: ${error.message}\n`)
  process.exitCode = 1
  if (process.env.RAPPEN_KEEP) throw error
  console.error(rappen('logs').out.slice(-3000))
} finally {
  await backupScript
  spawnSync('docker', ['compose', '-p', PROJECT, 'down', '-v', '--rmi', 'local', '--remove-orphans'], { cwd: inFolder(), stdio: 'ignore' })
  rmSync(folder, { recursive: true, force: true })
}
