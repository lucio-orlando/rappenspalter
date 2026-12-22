import path from 'node:path'
import { bin, root, run } from './lib.mjs'

const tsc = path.join(root, 'node_modules/.bin/tsc')

export function buildCore() {
  run(tsc, ['-p', 'packages/core/tsconfig.json'])
}
export function buildApi() {
  run(bin('apps/api', 'prisma'), ['generate'], { cwd: path.join(root, 'apps/api'), env: { DATABASE_URL: '' }, quiet: true })
  run(tsc, ['-p', 'apps/api/tsconfig.json'])
}
export function buildWeb() {
  run(bin('apps/web', 'vite'), ['build', '--logLevel', 'warn'], { cwd: path.join(root, 'apps/web') })
}
export function buildAll() {
  buildCore()
  buildApi()
  buildWeb()
}

if (process.argv[1] === import.meta.filename) buildAll()
