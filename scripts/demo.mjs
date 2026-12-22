// pnpm demo: database, migrations, demo household, api, and web app with one command.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { buildAll } from './build.mjs'
import { ensureDb } from './db.mjs'
import { freePort, readState, root, say, writeState } from './lib.mjs'
import { migrate, seed, startStack } from './stack.mjs'

/** A demo that was closed the hard way can leave its two processes behind. Only ever stop our own. */
function stopLeftovers() {
  for (const pid of readState().pids ?? []) {
    const { stdout } = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
    if (stdout.includes('apps/api/dist/main.js') || stdout.includes(path.join(root, 'apps/web'))) process.kill(pid, 'SIGTERM')
  }
  writeState({ pids: [] })
}

try {
  console.log('\nRappenspalter\n')
  stopLeftovers()
  say('Building …')
  buildAll()
  const db = await ensureDb()
  migrate(db.url)
  const seeded = seed(db.url, [...(process.argv.includes('--reset') ? ['--reset'] : []), '--samples', path.join(root, 'samples')])
  say(seeded === 'seeded' ? 'Lea and Marco have moved in.' : 'Keeping what is already there. Fresh start: pnpm demo:reset')

  const apiPort = await freePort(Number(process.env.RAPPEN_API_PORT ?? 4711))
  const webPort = await freePort(Number(process.env.RAPPEN_WEB_PORT ?? 4710))
  const stack = await startStack({ databaseUrl: db.url, apiPort, webPort })
  writeState({ pids: stack.pids })
  console.log(`
  Open   http://localhost:${webPort}
  Login  one click as Lea or Marco
         or lea@example.com / marco@example.com, password rappenspalter
  Stop   Ctrl+C
`)
  const finish = () => {
    stack.stop()
    writeState({ pids: [] })
    process.exit(0)
  }
  process.on('SIGINT', finish)
  process.on('SIGTERM', finish)
  await stack.crashed.catch((error) => {
    stack.stop()
    throw error
  })
} catch (error) {
  console.error(`\n  ${error.message}\n`)
  process.exit(1)
}
