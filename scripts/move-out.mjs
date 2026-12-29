// pnpm move-out: your own household in one file, to take it to a server. Changes nothing here.
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, openSync, readFileSync, rmSync, statSync } from 'node:fs'
import path from 'node:path'
import { ensureDb, HOME_DB } from './db.mjs'
import { root } from './lib.mjs'

const file = path.join(root, 'my-household.dump')
try {
  if (existsSync(file)) throw new Error(`${file} exists already. Move it away first.`)
  const { url } = await ensureDb(HOME_DB)
  const { port, password, username } = new URL(url)
  // The small database that comes with the app has no tool for this, so it is taken from the PostgreSQL image.
  const [, image] = /^\s+image: (postgres\S+)$/m.exec(readFileSync(path.join(root, 'scripts/db/compose.yaml'), 'utf8'))
  const out = openSync(file, 'wx', 0o600)
  const { status } = spawnSync(
    'docker',
    ['run', '--rm', '--add-host', 'host.docker.internal:host-gateway', '-e', 'PGPASSWORD', image, 'pg_dump', '--format=custom', '-h', 'host.docker.internal', '-p', port, '-U', username, HOME_DB],
    { env: { ...process.env, PGPASSWORD: password }, stdio: ['ignore', out, 'inherit'] },
  )
  if (status !== 0 || statSync(file).size === 0) {
    rmSync(file, { force: true })
    throw new Error('That did not work. Docker has to run for this.')
  }
  chmodSync(file, 0o600)
  console.log(`\n  ${file}\n\n  It holds everything, and it is not encrypted. Copy it to the server, restore it there, and delete it in both places.\n  How: docs/server.md\n`)
} catch (error) {
  console.error(`\n  ${error.message}\n`)
  process.exit(1)
}
