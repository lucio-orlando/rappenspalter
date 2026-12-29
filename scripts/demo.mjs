// pnpm demo: two invented people with 14 months of invented money.
import path from 'node:path'
import { root, say } from './lib.mjs'
import { serve } from './serve.mjs'
import { DEMO, seed } from './stack.mjs'

await serve({
  title: 'Rappenspalter, the demo',
  database: 'rappenspalter',
  port: 4710,
  pidsKey: 'pids',
  env: DEMO,
  prepare: (url) => {
    const seeded = seed(url, [...(process.argv.includes('--reset') ? ['--reset'] : []), '--samples', path.join(root, 'samples')])
    say(seeded === 'seeded' ? 'Lea and Marco have moved in.' : 'Keeping what is already there. Fresh start: pnpm demo:reset')
  },
  ready: (address) => `
  Open   ${address}
  Login  one click as Lea or Marco
         or lea@example.com / marco@example.com, password rappenspalter
  Stop   Ctrl+C
`,
})
