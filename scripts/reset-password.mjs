// pnpm reset-password you@example.ch: a link for a new password, for the household on this computer.
import { HOME_DB, ensureDb } from './db.mjs'
import { root, run } from './lib.mjs'
import { apiEnv } from './stack.mjs'

try {
  const { url } = await ensureDb(HOME_DB)
  console.log(run(process.execPath, ['apps/api/dist/auth/cli.js', 'reset-link', process.argv[2] ?? ''], { cwd: root, env: apiEnv(url), quiet: true }))
} catch (error) {
  // What the command itself had to say is there already.
  console.error(error.message)
  process.exitCode = 1
}
