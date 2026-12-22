import { defineConfig } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // `prisma generate` runs before a database exists, so an empty URL is fine there.
  datasource: { url: process.env['DATABASE_URL'] ?? '' },
})
