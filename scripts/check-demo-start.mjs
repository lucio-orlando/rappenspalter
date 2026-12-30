// Does "pnpm demo" keep its promise, one click as Lea or Marco? GitHub runs this. It uses the demo of this folder, so not while that runs.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { readState, root } from './lib.mjs'

const isRunning = (pid) => { try { return process.kill(pid, 0) } catch { return false } }
if ((readState().pids ?? []).some(isRunning)) throw new Error('The demo runs. Stop it first with Ctrl+C.')

const demo = spawn(process.execPath, [path.join(root, 'scripts/demo.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] })
const ended = new Promise((resolve) => demo.once('exit', resolve))
try {
  let said = ''
  const address = await new Promise((resolve, reject) => {
    demo.stdout.on('data', (data) => {
      said += data
      const open = /Open {3}(http:\S+)/.exec(said)
      if (open) resolve(open[1])
    })
    ended.then(() => reject(new Error('The demo stopped before it was ready.')))
  })
  for (const name of ['lea', 'marco']) {
    const { status } = await fetch(`${address}/api/auth/demo`, { method: 'POST', headers: { 'x-rappen': '1', 'content-type': 'application/json' }, body: JSON.stringify({ email: `${name}@example.com` }) })
    if (status !== 204) throw new Error(`One click as ${name} does not work: ${status}`)
  }
  const { demo: people } = await (await fetch(`${address}/api/auth/options`)).json()
  if (people.length !== 2) throw new Error('The login page does not offer Lea and Marco.')
  console.log('  ok  pnpm demo starts, and lets Lea and Marco in with one click')
} catch (error) {
  console.error(`  FAILED: ${error.message}`)
  process.exitCode = 1
} finally {
  demo.kill('SIGTERM')
  await ended
}
