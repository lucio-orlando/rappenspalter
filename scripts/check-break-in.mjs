// The commands that replace secrets, and every command of the guide "After a break-in", in the order in which it gives them.
// Part of pnpm check:server.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { newServer, PASSWORD, step } from './check-server-lib.mjs'

const NEXT = 'nineteen quiet lamps under Bern'
const settings = (server) => Object.fromEntries(readFileSync(server.inFolder('.env'), 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => l.split(/=(.*)/s).slice(0, 2)))
const backups = (server) => readdirSync(server.inFolder('backups')).filter((f) => f.endsWith('.age')).sort()
const old = newServer({ project: 'rappenspalter-check-old', https: 4953, http: 4954 })
let next
const status = async (server, ...call) => (await server.api(...call)).status

try {
  let codes, before, early
  await step('a server with somebody in it', async () => {
    old.unpack()
    old.must('start')
    codes = await old.moveIn()
    before = settings(old)
    old.must('backup')
    early = backups(old).at(-1)
  })

  await step('a new secret logs nobody out, and phones and recovery codes still fit', async () => {
    assert.match(old.must('new-secret'), /nobody was logged out/)
    const now = settings(old)
    assert.deepEqual([now.SESSION_SECRET_PREVIOUS === before.SESSION_SECRET, now.SESSION_SECRET === before.SESSION_SECRET, now.SETUP_CODE], [true, false, before.SETUP_CODE])
    assert.equal(statSync(old.inFolder('.env')).mode & 0o077, 0)
    assert.equal((await old.api('GET', '/auth/me')).json().oldCodes, true)
    await old.login()
    assert.equal(await status(old, 'POST', '/auth/login', { email: 'anna@example.com', password: PASSWORD }), 204)
    assert.equal(await status(old, 'POST', '/auth/code', { code: codes[0] }), 204)
    assert.equal(old.rappen('new-secret').ok, false)
  })
  await step('a change of the secret that broke off halfway loses no phone', async () => {
    // As if nothing had happened yet, in a server that cannot start anew.
    assert.equal(old.rappenWith('yes\n', 'forget-old-secret').ok, true)
    const first = settings(old)
    const dockerfile = readFileSync(old.inFolder('Dockerfile'), 'utf8'), roles = readFileSync(old.inFolder('db/roles.sql'), 'utf8')
    writeFileSync(old.inFolder('Dockerfile'), `${dockerfile}\nRUN false\n`)
    assert.equal(old.rappen('new-secret').ok, false)
    assert.deepEqual(settings(old), first)
    writeFileSync(old.inFolder('Dockerfile'), dockerfile)
    writeFileSync(old.inFolder('db/roles.sql'), roles.replace('commit;', 'select * from nothing_like_this;\ncommit;'))
    const half = old.rappen('new-secret')
    assert.deepEqual([half.ok, /NOT finished/.test(half.out), settings(old).SESSION_SECRET_PREVIOUS], [false, true, first.SESSION_SECRET])
    const refused = old.rappenWith('yes\n', 'forget-old-secret')
    assert.deepEqual([refused.ok, /does not run with the new secret/.test(refused.out), settings(old).SESSION_SECRET_PREVIOUS], [false, true, first.SESSION_SECRET])
    writeFileSync(old.inFolder('db/roles.sql'), roles)
    const again = old.rappen('new-secret')
    assert.deepEqual([again.ok, /The app runs with it now/.test(again.out), settings(old).SESSION_SECRET_PREVIOUS], [false, true, first.SESSION_SECRET])
    await old.login()
  })
  await step('a restore that cannot build the app changes nothing and closes nothing', async () => {
    const dockerfile = readFileSync(old.inFolder('Dockerfile'), 'utf8')
    writeFileSync(old.inFolder('Dockerfile'), `${dockerfile}\nRUN false\n`)
    const { ok, out } = old.rappen('restore', `server/backups/${early}`, 'server/backup-key.txt')
    assert.deepEqual([ok, /Nothing was changed/.test(out), await status(old, 'GET', '/auth/me')], [false, true, 200])
    writeFileSync(old.inFolder('Dockerfile'), dockerfile)
  })
  await step('the old secret goes only after a yes, and says who needs new codes', async () => {
    const no = old.rappenWith('no\n', 'forget-old-secret')
    assert.deepEqual([no.ok, /Anna/.test(no.out), !!settings(old).SESSION_SECRET_PREVIOUS], [false, true, true])
    assert.equal(old.rappenWith('yes\n', 'forget-old-secret').ok, true)
    assert.equal(settings(old).SESSION_SECRET_PREVIOUS, '')
    await old.login()
    assert.equal((await old.api('GET', '/auth/safety')).json().codesLeft, 0)
  })
  await step('the database gets new passwords, and the old ones open nothing', async () => {
    old.must('new-db-passwords')
    const now = settings(old)
    assert.notEqual(now.DB_APP_PASSWORD, before.DB_APP_PASSWORD)
    const connects = (role, password) => spawnSync('docker', ['exec', '-e', `PGPASSWORD=${password}`, 'rappenspalter-check-old-db-1', 'sh', '-c', `psql -h "$(hostname -i)" -U ${role} -d rappenspalter -Atc 'select 1'`]).status === 0
    assert.deepEqual([connects('rappen', before.DB_OWNER_PASSWORD), connects('rappen_app', before.DB_APP_PASSWORD), connects('rappen', now.DB_OWNER_PASSWORD), connects('rappen_app', now.DB_APP_PASSWORD)], [false, false, true, true])
    assert.equal(await status(old, 'GET', '/auth/me'), 200)
  })
  await step('a new key for the backups', () => {
    // The old one is still here, and must not be lost.
    assert.equal(old.rappen('new-backup-key').ok, false)
    assert.equal(settings(old).BACKUP_TO, before.BACKUP_TO)
    renameSync(old.inFolder('backup-key.txt'), path.join(old.folder, 'old-key.txt'))
    old.must('new-backup-key')
    const opens = (key, file) => spawnSync('docker', ['run', '--rm', '-i', '--network', 'none', '-u', '0:0', '-v', `${key}:/key:ro`, 'rappenspalter-backup-tool', 'open', '/key'], { input: readFileSync(old.inFolder('backups', file)) }).status === 0
    const [first, last] = [backups(old)[0], backups(old).at(-1)]
    assert.deepEqual([opens(path.join(old.folder, 'old-key.txt'), first), opens(path.join(old.folder, 'old-key.txt'), last), opens(old.inFolder('backup-key.txt'), last)], [true, false, true])
  })

  await step('a backup from before the change fits again with the secret of its time', async () => {
    old.change('SESSION_SECRET_PREVIOUS=\n', `SESSION_SECRET_PREVIOUS=${before.SESSION_SECRET}\n`)
    old.must('restore', `server/backups/${early}`, 'old-key.txt')
    old.app.used = 0
    await old.login()
    assert.equal(old.rappenWith('yes\n', 'forget-old-secret').ok, true)
    await old.login()
  })

  await step('after a break-in: close it, and keep the traces', async () => {
    assert.equal(await status(old, 'POST', '/accounts', { name: 'Good', kind: 'BANK', owner: 'me', iban: null }), 201)
    old.must('backup')
    assert.equal((await old.ask('POST', `${old.site}/api/auth/login`, { body: { email: 'anna@example.com', password: 'a guess' } })).status, 401)
    old.must('stop')
    await assert.rejects(old.api('GET', '/auth/options'))
    assert.match(old.must('logs', '--tail', 'all', '--timestamps'), /wrong-password from/)
    assert.match(old.must('events', 'anna@example.com'), /second-step-on[^]*wrong-password/)
    await assert.rejects(old.api('GET', '/auth/options'))
    old.must('stop')
  })

  await step('a new server takes the backup, and nothing old opens it', async () => {
    const file = backups(old).at(-1)
    next = newServer({ project: 'rappenspalter-check-next', https: 4963, http: 4964 })
    next.unpack()
    next.must('start')
    writeFileSync(path.join(next.folder, file), readFileSync(old.inFolder('backups', file)))
    writeFileSync(path.join(next.folder, 'old-key.txt'), readFileSync(old.inFolder('backup-key.txt')), { mode: 0o600 })
    next.must('restore', file, 'old-key.txt')
    const secrets = settings(next)
    assert.equal(next.rappenWith('no\n', 'after-break-in').ok, false)
    assert.deepEqual(settings(next), secrets)
    const { ok, out } = next.rappenWith('yes\n', 'after-break-in')
    assert.ok(ok, out.slice(-3000))
    for (const name of ['SESSION_SECRET', 'SETUP_CODE', 'DB_OWNER_PASSWORD', 'DB_APP_PASSWORD']) assert.notEqual(settings(next)[name], secrets[name], name)

    for (const [name, value] of old.jar) next.jar.set(name, value)
    assert.equal(await status(next, 'GET', '/auth/me'), 401)
    assert.equal(await status(next, 'POST', '/auth/login', { email: 'anna@example.com', password: PASSWORD }), 401)
    const [, token] = /Anna \(anna@example\.com\)\n\S+\/reset#([\w-]+)/.exec(out)
    assert.equal(await status(next, 'POST', '/auth/reset', { token, password: NEXT }), 204)
    assert.equal(await status(next, 'POST', '/auth/login', { email: 'anna@example.com', password: NEXT }), 204)
    assert.equal((await next.api('GET', '/auth/session')).json().next, 'second-step')
    assert.equal((await next.setUpPhone()).length, 10)
    assert.deepEqual(await next.accounts(), ['Good'])
    assert.equal(existsSync(next.inFolder('.env.new')), false)
    // A second person, or a link that has run out.
    assert.match(next.must('reset-link', 'anna@example.com'), /reset#/)
  })
} finally {
  old.close()
  next?.close()
}
