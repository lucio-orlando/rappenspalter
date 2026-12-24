import { execFileSync } from 'node:child_process'
import path from 'node:path'
import type { TestProject } from 'vitest/node'

// Parts of the suite can run at the same time, each with a database of its own.
const TEST_DB = process.env['RAPPEN_TEST_DB'] ?? 'rappenspalter_test'

export default async function setup(project: TestProject) {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore plain JavaScript, shared with the demo scripts
  const db = await import('../../../scripts/db.mjs')
  await db.ensureDb('postgres')
  await db.dropDatabase(TEST_DB)
  const { url } = await db.ensureDb(TEST_DB)
  execFileSync(path.resolve('node_modules/.bin/prisma'), ['migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' })
  project.provide('databaseUrl', url)
}

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string
  }
}
