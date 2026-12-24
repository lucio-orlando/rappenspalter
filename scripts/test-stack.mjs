// The stacks behind the browser tests: a demo household, and an installation nobody has used yet. Playwright starts and stops them.
import { startServerStack, startTestStack } from './stack.mjs'

const port = (name) => Number(process.env[name])
const stacks = []
if (process.env.RAPPEN_FRESH_WEB_PORT) {
  stacks.push(await startTestStack({ name: 'rappen_fresh', apiPort: port('RAPPEN_FRESH_API_PORT'), webPort: port('RAPPEN_FRESH_WEB_PORT'), empty: true }))
}
if (process.env.RAPPEN_SERVER_PORT) stacks.push(await startServerStack({ name: 'rappen_server', port: port('RAPPEN_SERVER_PORT') }))
// Last, because Playwright begins as soon as this one answers.
stacks.push(await startTestStack({ name: 'rappen_e2e', apiPort: port('RAPPEN_API_PORT'), webPort: port('RAPPEN_WEB_PORT'), flags: ['--both-open', '--extremes'] }))
const finish = () => {
  for (const stack of stacks) stack.stop()
  process.exit(0)
}
process.on('SIGINT', finish)
process.on('SIGTERM', finish)
await Promise.race(stacks.map((s) => s.crashed))
