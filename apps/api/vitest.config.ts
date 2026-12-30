import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    swc.vite({
      module: { type: 'es6' },
      jsc: { target: 'es2022', parser: { syntax: 'typescript', decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true } },
    }),
  ],
  test: {
    globalSetup: './test/global-setup.ts',
    env: { DEMO_MODE: 'true', SESSION_SECRET: 'test-secret-test-secret-test-secret-test', APP_TODAY: '2026-12-10' },
    // All files share one database.
    fileParallelism: false,
    // The machines of GitHub are several times slower.
    testTimeout: process.env['CI'] ? 120_000 : 30_000,
    hookTimeout: process.env['CI'] ? 180_000 : 60_000,
  },
})
