import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { inject } from 'vitest'
import type { ImportPlanItem, ImportResultDto } from '@rappen/core'

process.env['DATABASE_URL'] = inject('databaseUrl')

export const HEADER = { 'x-rappen': '1' }

export interface Person {
  get: (path: string) => Promise<{ status: number; body: any }>
  send: (method: 'post' | 'put' | 'delete', path: string, body?: object) => Promise<{ status: number; body: any }>
  upload: (path: string, files: [name: string, content: string | Buffer][], plan?: ImportPlanItem[]) => Promise<{ status: number; body: ImportResultDto }>
}

/** A running api on an empty database, optionally with the demo household in it. */
export async function startWorld(demo: false | { marcoIsDone: boolean } = { marcoIsDone: false }) {
  const { createApp } = await import('../src/app.js')
  const { PrismaService } = await import('../src/common/prisma.service.js')
  const { clearAll, seedDemo } = await import('../src/demo/seed.js')
  const app = (await createApp()) as NestExpressApplication
  await app.init()
  const prisma = app.get(PrismaService)
  await clearAll(prisma)
  const seeded = demo ? await seedDemo(app, demo) : null

  const as = async (email: string): Promise<Person> => {
    const login = await request(app.getHttpServer()).post('/api/auth/demo').set(HEADER).send({ email })
    const cookie = login.headers['set-cookie']![0]!.split(';')[0]!
    return {
      get: (path) => request(app.getHttpServer()).get(`/api${path}`).set('Cookie', cookie),
      send: (method, path, body) => request(app.getHttpServer())[method](`/api${path}`).set(HEADER).set('Cookie', cookie).send(body),
      upload: (path, files, plan = []) => {
        const call = request(app.getHttpServer()).post(`/api${path}`).set(HEADER).set('Cookie', cookie).field('plan', JSON.stringify(plan))
        for (const [name, content] of files) call.attach('files', Buffer.from(content), name)
        return call
      },
    }
  }
  /** Every route the application has, read from the router, so a new endpoint cannot be forgotten in a test. */
  const routes = (): { method: string; path: string }[] => {
    const { stack } = (app.getHttpAdapter().getInstance() as unknown as { router: { stack: { route?: { path: string; methods: Record<string, boolean> } }[] } }).router
    return stack.flatMap(({ route }) => (route ? Object.keys(route.methods).map((method) => ({ method, path: route.path.replace(/^\/api/, '') })) : []))
  }
  return { app, prisma, routes, seeded: seeded!, as, server: app.getHttpServer(), stop: () => app.close() }
}
export type World = Awaited<ReturnType<typeof startWorld>>
