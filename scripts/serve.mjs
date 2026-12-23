// What `pnpm start` and `pnpm demo` have in common: build, database, api, and web app with one command.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { buildAll } from './build.mjs'
import { ensureDb } from './db.mjs'
import { freePort, HOST, readState, root, say, writeState } from './lib.mjs'
import { migrate, startStack } from './stack.mjs'

/** One that was closed the hard way can leave its two processes behind. Only ever stop our own, and only of the same kind. */
function stopLeftovers(pidsKey) {
  for (const pid of readState()[pidsKey] ?? []) {
    const { stdout } = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
    if (stdout.includes('apps/api/dist/main.js') || stdout.includes(path.join(root, 'apps/web'))) process.kill(pid, 'SIGTERM')
  }
  writeState({ [pidsKey]: [] })
}

/** `prepare` gets the database address before anything starts, `ready` says what to tell once it runs. */
export async function serve({ title, database, port, pidsKey, env = {}, prepare = () => {}, ready }) {
  try {
    console.log(`\n${title}\n`)
    stopLeftovers(pidsKey)
    say('Building …')
    buildAll()
    const { url } = await ensureDb(database)
    migrate(url)
    prepare(url)
    const webPort = await freePort(Number(process.env.RAPPEN_WEB_PORT ?? port))
    const apiPort = await freePort(Number(process.env.RAPPEN_API_PORT ?? port + 1))
    const stack = await startStack({ databaseUrl: url, apiPort, webPort, env })
    writeState({ [pidsKey]: stack.pids })
    console.log(ready(`http://${HOST}:${webPort}`))
    const finish = () => {
      stack.stop()
      writeState({ [pidsKey]: [] })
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
}
