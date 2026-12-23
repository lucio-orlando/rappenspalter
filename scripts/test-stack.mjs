// The stack behind the browser tests. Playwright starts and stops it.
import { startTestStack } from './stack.mjs'

const stack = await startTestStack({ name: 'rappen_e2e', apiPort: Number(process.env.RAPPEN_API_PORT), webPort: Number(process.env.RAPPEN_WEB_PORT), flags: ['--both-open', '--extremes'] })
const finish = () => {
  stack.stop()
  process.exit(0)
}
process.on('SIGINT', finish)
process.on('SIGTERM', finish)
await stack.crashed
