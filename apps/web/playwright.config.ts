import { defineConfig } from '@playwright/test'

const web = 4750
const api = 4751
/** The app's own name for this computer, see vite.config.ts. */
export const HOST = 'rappenspalter.localhost'
/** An installation nobody has used yet. */
export const FRESH = 4760
/** Like a server on the internet, with https. */
export const SERVER = 4765

/** The machines of GitHub are several times slower. More time changes nothing about what is checked. */
const onGitHub = !!process.env['CI']

// One household, one database, and tests that build on each other like a real evening does.
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  timeout: onGitHub ? 240_000 : 60_000,
  expect: { timeout: onGitHub ? 25_000 : 8_000 },
  // The second one writes what failed on the page of the run.
  reporter: onGitHub ? [['list'], ['github']] : [['list']],
  use: { baseURL: `http://${HOST}:${web}`, locale: 'en-CH', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure', screenshot: 'only-on-failure', actionTimeout: onGitHub ? 40_000 : 15_000 },
  webServer: {
    command: 'node ../../scripts/test-stack.mjs',
    url: `http://127.0.0.1:${web}/api/health`,
    env: { RAPPEN_WEB_PORT: String(web), RAPPEN_API_PORT: String(api), RAPPEN_FRESH_WEB_PORT: String(FRESH), RAPPEN_FRESH_API_PORT: String(FRESH + 1), RAPPEN_SERVER_PORT: String(SERVER) },
    timeout: 90_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
