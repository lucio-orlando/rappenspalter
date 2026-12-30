// pnpm check: types, lint, unit, api, and browser tests, then one summary.
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { buildApi, buildCore, buildWeb } from './build.mjs'
import { ensureDb } from './db.mjs'
import { bin, root } from './lib.mjs'

const tsc = path.join(root, 'node_modules/.bin/tsc')
const exec = (command, args, cwd = root) => {
  const { status } = spawnSync(command, args, { cwd, stdio: 'inherit' })
  if (status !== 0) throw new Error('failed')
}
const steps = [
  ['Build core and api', () => { buildCore(); buildApi() }],
  ['Types: core', () => exec(tsc, ['-p', 'packages/core/tsconfig.test.json'])],
  ['Types: api', () => exec(tsc, ['-p', 'apps/api/tsconfig.test.json'])],
  ['Types: web', () => exec(tsc, ['-p', 'apps/web/tsconfig.json'])],
  ['Lint', () => exec(path.join(root, 'node_modules/.bin/eslint'), ['.', '--max-warnings', '0'])],
  ['Docs', () => exec(process.execPath, ['scripts/check-docs.mjs'])],
  ['Unit tests: core', () => exec(bin('packages/core', 'vitest'), ['run'], path.join(root, 'packages/core'))],
  ['Database', () => ensureDb()],
  ['Api tests', () => exec(bin('apps/api', 'vitest'), ['run'], path.join(root, 'apps/api'))],
  ['Build web', () => buildWeb()],
  ['Browser tests', () => exec(bin('apps/web', 'playwright'), ['test'], path.join(root, 'apps/web'))],
]
const results = []
for (const [name, step] of steps) {
  console.log(`\n── ${name}`)
  const started = Date.now()
  let ok = true
  try {
    await step()
  } catch (error) {
    ok = false
    if (error.message !== 'failed') console.error(error.message)
  }
  results.push({ name, ok, seconds: ((Date.now() - started) / 1000).toFixed(1) })
  if (!ok) break
}
console.log('\n── Summary')
for (const { name, ok, seconds } of results) console.log(`  ${ok ? '✓' : '✗'} ${name.padEnd(22)} ${seconds.padStart(6)} s`)
const passed = results.length === steps.length && results.every((r) => r.ok)
console.log(passed ? '\n  Everything passes.\n' : `\n  Stopped at: ${results.at(-1).name}\n`)
process.exit(passed ? 0 : 1)
