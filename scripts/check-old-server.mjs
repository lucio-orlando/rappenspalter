// Part of pnpm check:server. A server that began with the version before everything was hardened: the update must keep all of it.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { newServer, step } from './check-server-lib.mjs'
import { root } from './lib.mjs'

const OLD = '2e8ccc216f32cbd25ebc6e750fa741da5f805d60'
const PROJECT = 'rappenspalter-old'
const server = newServer({ project: PROJECT, https: 4973, http: 4974 })
const { accounts, api, close, folder, inFolder, login, moveIn, must, rappen } = server
const superuser = (query, db = 'rappenspalter') => execFileSync('docker', ['exec', `${PROJECT}-db-1`, 'psql', '-U', 'rappen', '-d', db, '-Atc', query], { encoding: 'utf8' }).trim()
const notMoved = `select count(*) from pg_class where relnamespace = 'public'::regnamespace and relowner <> 'rappen_migrate'::regrole and relkind in ('r', 'S', 'v')`
const passwordOf = (name) => new RegExp(`^${name}=(.*)$`, 'm').exec(readFileSync(inFolder('.env'), 'utf8'))?.[1]
const inside = (user, password, query) => execFileSync('docker', ['run', '--rm', '--network', `${PROJECT}_inside`, '-e', 'PGPASSWORD', '--entrypoint', 'psql', `${PROJECT}-db`, '-h', 'db', '-U', user, '-d', 'rappenspalter', '-Atc', query], { encoding: 'utf8', env: { ...process.env, PGPASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'] }).trim()

try {
  await step('an old server runs, with a household and a backup', async () => {
    server.unpack(OLD)
    must('start')
    await moveIn()
    assert.ok((await api('POST', '/accounts', { name: 'From before', kind: 'BANK', owner: 'me', iban: null })).status < 300)
    must('backup')
    assert.equal(passwordOf('DB_MIGRATE_PASSWORD'), undefined)
  })
  const oldBackup = readdirSync(inFolder('backups')).filter((f) => f.endsWith('.age')).sort().at(-1)

  await step('"update" brings it to this version, and the open login stays', async () => {
    execFileSync('sh', ['-c', `git archive HEAD | tar x -C "${folder}"`], { cwd: root })
    const before = readdirSync(inFolder('backups')).length
    must('update')
    assert.ok(readdirSync(inFolder('backups')).length > before)
    assert.deepEqual(await accounts(), ['From before'])
    assert.ok((await api('GET', '/auth/me')).json().backup.at)
  })
  await step('the old password and the old phone still fit, and the password is stored more strongly', async () => {
    assert.match(superuser('select "passwordHash" from "User" where email is not null'), /m=19456/)
    await login()
    assert.match(superuser('select "passwordHash" from "User" where email is not null'), /m=65536,t=3/)
    assert.deepEqual(await accounts(), ['From before'])
  })
  const smallRoles = () => {
    assert.equal(superuser(notMoved), '0')
    assert.equal(superuser(`select string_agg(rolname, ',' order by rolname) from pg_roles where rolsuper`), 'rappen')
    const [migrate, app, backup] = ['MIGRATE', 'APP', 'BACKUP'].map((name) => passwordOf(`DB_${name}_PASSWORD`))
    assert.equal(inside('rappen_migrate', migrate, 'create table trial (id serial primary key); drop table trial; select 1').split('\n').at(-1), '1')
    assert.equal(inside('rappen_backup', backup, 'select count(*) from "Account"'), '1')
    assert.equal(inside('rappen_app', app, 'select count(*) from "Account"'), '1')
    // It may have the rows of these two counted, and of no other.
    assert.equal(superuser(`select string_agg(relname, ',' order by relname) from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace and has_table_privilege('rappen_app', oid, 'maintain')`), 'Split,Transaction')
    for (const [user, password, query] of [
      ['rappen_backup', backup, 'delete from "Account"'], ['rappen_backup', backup, 'update "BackupState" set told = now()'], ['rappen_backup', backup, 'create table x (id int)'],
      ['rappen_app', app, 'drop table "Account"'], ['rappen_app', app, 'create table x (id int)'],
      ['rappen_migrate', migrate, `copy (select 1) to program 'true'`], ['rappen_migrate', migrate, 'create role x'], ['rappen_migrate', migrate, 'select passwd from pg_shadow'],
    ]) assert.throws(() => inside(user, password, query), /permission denied|must be owner/, `${user}: ${query}`)
  }
  await step('each program has only the rights it needs, and none is a superuser', smallRoles)

  await step('a backup of the old version can be put in place, and the rights are the same afterwards', async () => {
    assert.ok((await api('POST', '/accounts', { name: 'Later', kind: 'BANK', owner: 'me', iban: null })).status < 300)
    must('restore', `server/backups/${oldBackup}`, 'server/backup-key.txt')
    server.jar.clear()
    await login()
    assert.deepEqual(await accounts(), ['From before'])
    smallRoles()
    must('backup')
  })
  await step('new passwords for the database are in use, and the old ones are not', async () => {
    const old = passwordOf('DB_BACKUP_PASSWORD')
    must('new-db-passwords')
    assert.throws(() => inside('rappen_backup', old, 'select 1'), /authentication failed/)
    smallRoles()
    must('backup')
    assert.deepEqual(await accounts(), ['From before'])
  })
  await step('a failure in the roles changes nothing and stops the start', () => {
    const file = inFolder('db/roles.sql'), text = readFileSync(file, 'utf8')
    writeFileSync(file, text.replace('commit;', 'select * from nothing_like_this;\ncommit;'))
    assert.equal(rappen('start').ok, false)
    // The same for a folder that was only copied in part.
    rmSync(file)
    assert.equal(rappen('start').ok, false)
    writeFileSync(file, text)
    must('start')
  })
} catch (error) {
  console.error(rappen('logs').out.slice(-6000))
  throw error
} finally {
  close()
}
