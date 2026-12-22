import { defineConfig } from '@playwright/test'

const web = 4750
const api = 4751

// One household, one database, and tests that build on each other like a real evening does.
export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 8_000 },
  reporter: [['list']],
  use: { baseURL: `http://localhost:${web}`, locale: 'en-CH', viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'node ../../scripts/test-stack.mjs',
    url: `http://127.0.0.1:${web}/api/health`,
    env: { RAPPEN_WEB_PORT: String(web), RAPPEN_API_PORT: String(api) },
    timeout: 90_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
  },
})
