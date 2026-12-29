// pnpm check:server: puts the server package together in a folder of its own, with Docker, and treats it like the internet would.
import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { docker, newServer, PASSWORD, step } from './check-server-lib.mjs'
import { portIsOpen, root } from './lib.mjs'

const PROJECT = 'rappenspalter-check', HTTPS = 4943, HTTP = 4980, INSIDE = 4988
const { accounts, api, ask, change, close, folder, HOST, inFolder, jar, login, must, phone, psql, rappen, setUpPhone, site, unpack } = newServer({ project: PROJECT, https: HTTPS, http: HTTP })
// At the same time, with containers of their own.
const others = ['check-backup.mjs', 'check-break-in.mjs', 'check-old-server.mjs', 'check-demo.mjs', 'check-local.mjs', 'check-images.mjs'].map((file) => promisify(execFile)(process.execPath, [path.join(root, 'scripts', file)], { maxBuffer: 1e8 }).then(({ stdout }) => ({ stdout }), (error) => ({ error })))
try {
  await step('setup makes safe settings, once', () => {
    unpack()
    const env = readFileSync(inFolder('.env'), 'utf8')
    assert.equal(statSync(inFolder('.env')).mode & 0o077, 0)
    assert.equal(statSync(inFolder('backup-key.txt')).mode & 0o077, 0)
    assert.match(readFileSync(inFolder('backup-key.txt'), 'utf8'), /AGE-SECRET-KEY-/)
    assert.doesNotMatch(env, /AGE-SECRET-KEY-/)
    assert.equal(rappen('setup', HOST).ok, false)
    assert.equal(readFileSync(inFolder('.env'), 'utf8'), env)
  })
  await step('a check before the start says what is missing, and stops only for what cannot work', () => {
    // What this server is like is made up here.
    const tools = path.join(folder, 'tools')
    mkdirSync(tools)
    const tool = (name, text) => writeFileSync(path.join(tools, name), `#!/bin/sh\n${text}\n`, { mode: 0o700 })
    const check = (command = 'check') => {
      const { status, stdout, stderr } = spawnSync(inFolder('rappen'), [command], { encoding: 'utf8', env: { ...process.env, PATH: `${tools}:${process.env.PATH}` } })
      return { ok: status === 0, out: stdout + stderr }
    }
    tool('hostname', 'echo "192.0.2.7 2001:db8::7"')
    tool('getent', 'printf "192.0.2.7 STREAM\\n192.0.2.7 DGRAM\\n"')
    tool('ss', 'exit 0')
    const fine = check()
    assert.deepEqual([fine.ok, /NO /.test(fine.out)], [true, false], fine.out)
    assert.match(fine.out, /ok +money\.localhost leads to this server/)
    assert.match(fine.out, /LOOK +.*SMTP_URL/)
    assert.match(fine.out, /LOOK +.*backup-key\.txt/)
    tool('getent', 'exit 2')
    assert.match(check().out, /LOOK +money\.localhost leads nowhere/)
    tool('getent', 'echo "198.51.100.1 STREAM"')
    assert.match(check().out, /LOOK +money\.localhost leads to 198\.51\.100\.1/)
    tool('ss', `case "$*" in *:${HTTPS}*) echo LISTEN ;; esac`)
    for (const command of ['check', 'start']) {
      const taken = check(command)
      assert.equal(taken.ok, false)
      assert.match(taken.out, new RegExp(`NO +Port ${HTTPS} is taken`))
    }
    assert.equal(docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${PROJECT}`), '')
  })
  await step('everything starts', () => must('start'))

  await step('the outside sees https, strict rules, and nothing else', async () => {
    const plain = await ask('GET', `http://127.0.0.1:${HTTP}/login`, { headers: { Host: 'money.localhost' } })
    const { protocol, hostname } = new URL(plain.headers.location)
    assert.deepEqual([plain.status, protocol, hostname], [308, 'https:', 'money.localhost'])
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
    const limits = docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${PROJECT}`).trim().split('\n').map((id) => docker('inspect', '--format', '{{.Name}} {{.HostConfig.Memory}} {{.HostConfig.PidsLimit}}', id).trim().split(' '))
    assert.ok(limits.length >= 5)
    for (const [name, memory, processes] of limits) assert.ok(Number(memory) > 0 && Number(processes) > 0, `${name} has no limits`)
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
    assert.equal((await setUpPhone()).length, 10)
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
    assert.equal((await setUpPhone()).length, 10)
    assert.deepEqual(await accounts(), ['Again', 'Before'])
  })

  await step('a test mail says what is wrong with the settings', () => {
    assert.match(rappen('test-mail', 'anna@example.com').out, /SMTP_URL and MAIL_FROM/)
    // Read from the file as it is now, without a new start.
    const before = readFileSync(inFolder('.env'), 'utf8')
    change('SMTP_URL=\n', 'SMTP_URL=smtp://anna:very-hidden@127.0.0.1:1\n')
    change('MAIL_FROM=\n', 'MAIL_FROM=app@example.com\n')
    const { ok, out } = rappen('test-mail', 'anna@example.com')
    assert.deepEqual([ok, /127\.0\.0\.1:1/.test(out), /very-hidden/.test(out)], [false, true, false], out)
    writeFileSync(inFolder('.env'), before, { mode: 0o600 })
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
  for (const { stdout, error } of await Promise.all(others)) {
    if (error) process.stdout.write(error.stdout ?? '')
    if (error) throw error
    process.stdout.write(stdout)
  }
  console.log('\n  The server package works.\n')
} catch (error) {
  console.error(`\n  FAILED: ${error.message}\n`)
  process.exitCode = 1
  if (process.env.RAPPEN_KEEP) throw error
  console.error(rappen('logs').out.slice(-3000))
} finally {
  await Promise.all(others)
  close()
}
