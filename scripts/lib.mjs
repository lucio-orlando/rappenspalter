import { spawn, spawnSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
/** The app's own name for this computer, see apps/web/vite.config.ts. */
export const HOST = 'rappenspalter.localhost'
export const dataDir = path.join(root, '.data')
mkdirSync(dataDir, { recursive: true })

const statePath = path.join(dataDir, 'state.json')
export const readState = () => (existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {})
export const writeState = (patch) => {
  const next = { ...readState(), ...patch }
  writeFileSync(statePath, JSON.stringify(next, null, 2))
  return next
}

/** For secrets: whoever comes first writes it, and everybody reads the same. The file is there whole or not at all. */
export function writeOnce(file, text) {
  const own = `${file}.${process.pid}`
  writeFileSync(own, text, { mode: 0o600 })
  try {
    linkSync(own, file)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  } finally {
    rmSync(own, { force: true })
  }
}

export const say = (text) => console.error(`  ${text}`)

/** Path of a package binary inside a workspace, so nested scripts never need pnpm on PATH. */
export const bin = (workspace, name) => {
  const local = path.join(root, workspace, 'node_modules', '.bin', name)
  return existsSync(local) ? local : path.join(root, 'node_modules', '.bin', name)
}

export function run(command, args, { cwd = root, env = {}, quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  })
  if (result.status !== 0) {
    if (quiet) console.error(result.stdout, result.stderr)
    throw new Error(`${path.basename(command)} ${args.join(' ')} failed`)
  }
  return result.stdout ?? ''
}

export const start = (command, args, { cwd = root, env = {} } = {}) =>
  spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'inherit', 'inherit'] })

export const portIsOpen = (port, host = '127.0.0.1') =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host })
    const done = (open) => {
      socket.destroy()
      resolve(open)
    }
    socket.setTimeout(1000, () => done(false))
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })

export async function freePort(from) {
  for (let port = from; port < from + 50; port++) {
    if (!(await portIsOpen(port)) && !(await portIsOpen(port, '::1'))) return port
  }
  throw new Error(`No free port between ${from} and ${from + 50}`)
}

export async function waitForHttp(url, seconds = 40) {
  for (let i = 0; i < seconds * 5; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`${url} did not answer within ${seconds} seconds`)
}
