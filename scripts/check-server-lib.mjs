// What the checks of the server package share: a server of its own in a folder of its own, and a browser that speaks to it.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { root } from './lib.mjs'

export const PASSWORD = 'violet tractor sings 88 waltzes'
export const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' })
export const step = async (name, work) => {
  const from = Date.now()
  await work()
  console.log(`  ok  ${name} (${((Date.now() - from) / 1000).toFixed(1)} s)`)
}
const { codeAt } = await import(path.join(root, 'apps/api/dist/auth/totp.js'))

/** Invented data only. Everything it starts has the name of the project, and `close` removes it. */
export function newServer({ project: PROJECT, https: HTTPS, http: HTTP }) {
  assert.equal(docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${PROJECT}`), '', 'something from an earlier check is still there')
  const HOST = `money.localhost:${HTTPS}`

  const folder = mkdtempSync(path.join(tmpdir(), 'rappen-server-'))
  const inFolder = (...parts) => path.join(folder, 'server', ...parts)
  /** What is typed after the command stands in `input`. */
  const rappenWith = (input, ...args) => {
    const { status, stdout, stderr } = spawnSync(inFolder('rappen'), args, { cwd: folder, encoding: 'utf8', timeout: 400_000, input })
    return { ok: status === 0, out: stdout + stderr }
  }
  const rappen = (...args) => rappenWith('', ...args)
  const must = (...args) => {
    const { ok, out } = rappen(...args)
    assert.ok(ok, `rappen ${args.join(' ')}\n${out.slice(-3000)}`)
    return out
  }

  /** Speaks to the server like a browser. */
  function once(method, url, { body, headers = {}, jar } = {}) {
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
      let reached = protocol === 'http:'
      request.on('socket', (socket) => socket.on('secureConnect', () => (reached = true)))
      request.on('error', (error) => reject(Object.assign(error, { reached })))
      request.end(data)
    })
  }
  /**
   * Right after a start the web server takes connections a moment before its certificate is ready.
   * Such a request never reached the app, so it may be sent again. A server that is stopped refuses, and that counts at once.
   */
  async function ask(...call) {
    for (const until = Date.now() + 10_000; ; await new Promise((r) => setTimeout(r, 100))) {
      try {
        return await once(...call)
      } catch (error) {
        if (error.reached || error.code === 'ECONNREFUSED' || Date.now() > until) throw error
      }
    }
  }
  const site = `https://${HOST}`
  const jar = new Map()
  const api = (method, where, body, more = {}) => ask(method, `${site}/api${where}`, { body, jar, ...more })
  const app = { key: '', used: 0 }
  const phone = async () => {
    const step = Math.max(Math.floor(Date.now() / 30_000) - 1, app.used + 1)
    while (step > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 500))
    app.used = step
    return codeAt(app.key, step * 30_000)
  }
  const login = async (more, password = PASSWORD) => {
    assert.equal((await api('POST', '/auth/login', { email: 'anna@example.com', password }, more)).status, 204)
    assert.equal((await api('POST', '/auth/code', { code: await phone() }, more)).status, 204)
  }
  const accounts = async () => (await api('GET', '/accounts')).json().map((a) => a.name).sort()
  const psql = (query, role = 'rappen') => spawnSync('docker', ['exec', `${PROJECT}-db-1`, 'psql', '-U', role, '-d', 'rappenspalter', '-Atc', query], { encoding: 'utf8' })

  const change = (from, to) => writeFileSync(inFolder('.env'), readFileSync(inFolder('.env'), 'utf8').replace(from, to), { mode: 0o600 })

  /** The files of the last commit or of another one, with settings that do not get in the way of anything else on this computer. */
  const unpack = (version = 'HEAD') => {
    execFileSync('sh', ['-c', `git archive ${version} | tar x -C "${folder}"`], { cwd: root })
    must('setup', HOST)
    appendFileSync(inFolder('.env'), `PROJECT=${PROJECT}\nHTTP_PORT=${HTTP}\nHTTPS_PORT=${HTTPS}\n`)
  }
  const setUpPhone = async () => {
    app.key = (await api('POST', '/auth/second-step/start', {})).json().key
    app.used = 0
    return (await api('POST', '/auth/second-step/confirm', { code: await phone() })).json().codes
  }
  /** Anna sets the household up. Gives back her recovery codes. */
  const moveIn = async () => {
    const [, setupCode] = /^SETUP_CODE=(.*)$/m.exec(readFileSync(inFolder('.env'), 'utf8'))
    assert.equal((await api('POST', '/setup', { name: 'Anna', email: 'anna@example.com', password: PASSWORD, partnerName: 'Ben', setupCode })).status, 204)
    return setUpPhone()
  }
  const close = () => {
    spawnSync('docker', ['compose', '-p', PROJECT, 'down', '-v', '--rmi', 'local', '--remove-orphans'], { cwd: inFolder(), stdio: 'ignore' })
    rmSync(folder, { recursive: true, force: true })
  }
  return { accounts, api, app, ask, change, close, folder, HOST, inFolder, jar, login, moveIn, must, phone, psql, rappen, rappenWith, setUpPhone, site, unpack }
}
