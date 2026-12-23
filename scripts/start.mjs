// pnpm start: your own household, in its own database next to the demo.
import { HOME_DB } from './db.mjs'
import { writeState } from './lib.mjs'
import { serve } from './serve.mjs'

await serve({
  title: 'Rappenspalter',
  database: HOME_DB,
  port: 4700,
  pidsKey: 'homePids',
  // Browsers share cookies between ports, so the demo must not log you out here.
  env: { DEMO_MODE: 'false', COOKIE_NAME: 'rappen_home' },
  // From now on `pnpm clean` leaves this database alone.
  prepare: () => writeState({ home: true }),
  ready: (address) => `
  Open   ${address}
         The first time, it leads you through the setup.
  Stop   Ctrl+C. Everything is still there next time.
`,
})
