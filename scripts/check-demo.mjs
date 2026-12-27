// Part of pnpm check:server. The demo for everybody, as strangers on the internet would meet it.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { docker, newServer, step } from './check-server-lib.mjs'
import { root } from './lib.mjs'

const PROJECT = 'rappenspalter-demo-check', HTTPS = 4983, HTTP = 4984
const { api, ask, folder, HOST, inFolder, psql, site, close } = newServer({ project: PROJECT, https: HTTPS, http: HTTP })
const run = (...args) => {
  const { status, stdout, stderr } = spawnSync(inFolder('demo/run'), args, { encoding: 'utf8', timeout: 400_000 })
  return { ok: status === 0, out: stdout + stderr }
}
const enter = (jar, name = 'lea') => api('POST', '/auth/demo', { email: `${name}@example.com` }, { jar })

try {
  await step('the demo starts with one command and makes its own secrets', () => {
    execFileSync('sh', ['-c', `git archive HEAD | tar x -C "${folder}"`], { cwd: root })
    assert.equal(run('start').ok, false)
    assert.ok(run('settings', HOST).ok)
    appendFileSync(inFolder('demo/.env'), `PROJECT=${PROJECT}\nHTTP_PORT=${HTTP}\nHTTPS_PORT=${HTTPS}\n`)
    const { ok, out } = run('start')
    assert.ok(ok, out.slice(-3000))
  })
  const [one, two] = [new Map(), new Map()]
  await step('two strangers get a household each, and one logging out does not touch the other', async () => {
    for (const jar of [one, two]) assert.equal((await enter(jar)).status, 204)
    assert.equal(psql('select count(*) from "Household"').stdout.trim(), '2')
    assert.ok((await api('GET', '/accounts', undefined, { jar: one })).json().length > 1)
    assert.equal((await api('POST', '/auth/logout', undefined, { jar: one })).status, 204)
    assert.equal((await api('GET', '/auth/me', undefined, { jar: one })).status, 401)
    assert.equal((await api('GET', '/auth/me', undefined, { jar: two })).json().name, 'Lea')
    assert.equal((await enter(one, 'marco')).status, 204)
    assert.equal(psql('select count(*) from "Household"').stdout.trim(), '2')
  })
  await step('nobody can move in, and made up addresses do not get around the limit', async () => {
    assert.equal((await api('POST', '/setup', { name: 'Eve', email: 'eve@example.com', password: 'a long password', partnerName: 'Bob', setupCode: '' })).status, 404)
    const states = []
    for (let i = 0; i < 5; i++) states.push((await ask('POST', `${site}/api/auth/demo`, { body: { email: 'lea@example.com' }, headers: { 'X-Forwarded-For': `198.51.100.${i}` } })).status)
    assert.deepEqual(states, [204, 204, 204, 429, 429])
  })
  await step('only the proxy can be reached, and the app may not change the tables', () => {
    const ports = docker('ps', '--filter', `label=com.docker.compose.project=${PROJECT}`, '--format', '{{.Names}} {{.Ports}}').split('\n').filter((line) => line.includes('->'))
    assert.deepEqual(ports.map((line) => line.split(' ')[0]), [`${PROJECT}-web-1`])
    assert.match(psql('drop table "User"', 'rappen_app').stderr, /must be owner/)
    assert.doesNotMatch(psql('analyze "Transaction", "Split"', 'rappen_app').stderr, /permission denied/)
    assert.match(psql('analyze "User"', 'rappen_app').stderr, /permission denied/)
  })
  await step('it never starts as a server for real people at the same time', () => {
    const { status, stderr } = spawnSync('docker', ['exec', '-e', 'PUBLIC_URL=https://money.example', `${PROJECT}-api-1`, 'node', 'dist/main.js'], { encoding: 'utf8' })
    assert.notEqual(status, 0)
    assert.match(stderr, /never share an installation/)
  })
  await step('"delete" leaves nothing behind', () => {
    assert.ok(run('delete').ok)
    assert.equal(docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${PROJECT}`), '')
    assert.equal(docker('volume', 'ls', '-q', '--filter', `label=com.docker.compose.project=${PROJECT}`), '')
  })
} catch (error) {
  console.error(run('logs').out.slice(-6000))
  throw error
} finally {
  run('delete')
  close()
}
