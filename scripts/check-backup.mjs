// The backup script alone, with a small invented database: what it does when something goes wrong, which the whole server cannot show quickly.
// Part of pnpm check:server. Everything it starts has the name below, and is removed at the end.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { root } from './lib.mjs'

const NAME = 'rappenspalter-check-backup', IMAGE = `${NAME}-tool`
const docker = (args, input) => spawnSync('docker', args, { encoding: 'utf8', input, timeout: 300_000 })
const must = (args, input) => {
  const { status, stdout, stderr } = docker(args, input)
  assert.equal(status, 0, stderr)
  return stdout.trim()
}
const sh = (script) => must(['exec', '-e', 'PGHOST=127.0.0.1', '-e', 'PGUSER=rappen', '-e', 'PGPASSWORD=x', '-e', 'PGDATABASE=postgres', NAME, 'sh', '-c', script])
const once = (before = '', keep = 30) => docker(['exec', '-e', 'PGHOST=127.0.0.1', '-e', 'PGUSER=rappen', '-e', 'PGPASSWORD=x', '-e', 'PGDATABASE=postgres', '-e', `KEEP_DAYS=${keep}`, NAME, 'sh', '-c', `export BACKUP_TO=$(sed -n 's/^# public key: //p' /tmp/key); ${before} sh /usr/local/bin/backup once`])
const files = () => sh('ls -A /backups').split('\n').filter(Boolean)
const ok = (text) => console.log(`  ok  ${text}`)

export function checkBackup() {
  const pins = ['compose.yaml', 'scripts/db/compose.yaml', 'server/Dockerfile'].map((file) => /postgres:\S+@sha256:\w{64}/.exec(readFileSync(path.join(root, file), 'utf8'))?.[0])
  assert.ok(pins[0])
  assert.equal(new Set(pins).size, 1, 'compose.yaml, scripts/db/compose.yaml and server/Dockerfile name different versions of PostgreSQL')
  ok('every image is named by its content, and PostgreSQL is the same everywhere')
  try {
    execFileSync('docker', ['build', '-q', '-f', 'server/Dockerfile', '--target', 'backup', '-t', IMAGE, '.'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] })
    must(['run', '-d', '--name', NAME, '--network', 'none', '--entrypoint', 'docker-entrypoint.sh', '--tmpfs', '/backups', '-e', 'POSTGRES_USER=rappen', '-e', 'POSTGRES_PASSWORD=x', '-e', 'POSTGRES_DB=postgres', IMAGE, 'postgres'])
    for (let i = 0; i < 120 && docker(['exec', NAME, 'pg_isready', '-h', '127.0.0.1']).status !== 0; i++) execFileSync('sleep', ['0.5'])
    sh(`age-keygen -o /tmp/key 2>/dev/null; psql -qc 'create table "Row" (t text); insert into "Row" select repeat(md5(i::text), 20) from generate_series(1, 40000) i; insert into "Row" values ($$anna$$)'`)

    const first = once()
    assert.equal(first.status, 0, first.stderr)
    assert.equal(files().length, 1)
    assert.equal(sh(`sh /usr/local/bin/backup open /tmp/key < /backups/$(ls /backups) | pg_restore --file=- | grep -c '^anna$'`), '1')
    assert.equal(sh('ls /tmp | grep -c check || true'), '0')
    ok('a backup from before the app could be told is whole and can be read')

    sh(`psql -qc 'create table "BackupState" (id int primary key, "lastGood" timestamptz); insert into "BackupState" values (1, null)'`)
    const told = () => sh(`psql -Atc 'select coalesce(extract(epoch from now() - "lastGood") < 60, false) from "BackupState"'`)
    // Tools that break in the middle, in front of the real ones.
    const broken = (tool, script) => `mkdir -p /tmp/bin; printf '%s\\n' '#!/bin/sh' ${script.map((line) => `'${line}'`).join(' ')} > /tmp/bin/${tool}; chmod +x /tmp/bin/${tool}; export PATH=/tmp/bin:$PATH;`
    const cases = {
      'a dump that stops halfway without saying so': broken('pg_dump', ['/usr/local/bin/pg_dump "$@" | head -c 300000', 'exit 0']),
      'a dump that is no dump': broken('pg_dump', ['echo nonsense']),
      'a dump that fails': broken('pg_dump', ['/usr/local/bin/pg_dump "$@"', 'exit 1']),
      'an encryption that fails': broken('age', ['head -c 1000', 'exit 1']),
      'a wrong key': 'export BACKUP_TO=age1wrong;',
    }
    for (const [name, before] of Object.entries(cases)) {
      const result = once(before)
      sh('rm -rf /tmp/bin')
      assert.deepEqual([name, result.status, /FAILED/.test(result.stderr), files().length, told()], [name, 1, true, 1, 'f'])
      ok(`${name} is noticed, and leaves nothing behind`)
    }
    assert.equal(once().status, 0)
    assert.equal(told(), 't')
    ok('the app is told about a good one')

    // Old by name, and all with the time of today.
    const days = (from, to) => `for i in $(seq ${from} ${to}); do touch "/backups/rappenspalter-$(date -d "@$(($(date +%s) - i * 86400))" +%Y-%m-%d)-030000.dump.age"; done`
    sh(`rm -f /backups/*; touch /backups/notes.txt; ${days(1, 60)}`)
    assert.equal(once().status, 0)
    assert.equal(files().filter((f) => f.endsWith('.age')).length, 31)
    assert.ok(files().includes('notes.txt'))
    sh(`rm -f /backups/*; ${days(100, 140)}`)
    assert.equal(once().status, 0)
    assert.equal(files().length, 14)
    ok('old ones go by the day in their name, and the newest 14 always stay')

    // The loop, with a clock that only writes down how long it would sleep.
    const pauses = sh(`export KEEP_DAYS=30 BACKUP_TO=age1wrong; mkdir -p /tmp/bin; printf '%s\\n' '#!/bin/sh' 'echo $1 >> /tmp/pauses' 'kill $PPID' > /tmp/bin/sleep; chmod +x /tmp/bin/sleep; PATH=/tmp/bin:$PATH sh /usr/local/bin/backup daily >/dev/null 2>&1 || true
      export BACKUP_TO=$(sed -n 's/^# public key: //p' /tmp/key); PATH=/tmp/bin:$PATH sh /usr/local/bin/backup daily >/dev/null 2>&1 || true; cat /tmp/pauses`)
    assert.deepEqual(pauses.split('\n'), ['3600', '86400'])
    ok('after a failure the next try comes in an hour, otherwise in a day')
  } finally {
    docker(['rm', '-f', '-v', NAME])
    docker(['rmi', IMAGE])
  }
}
if (process.argv[1] === path.resolve(import.meta.filename)) checkBackup()
