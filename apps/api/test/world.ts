import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { inject } from 'vitest'
import { guessMapping, type ImportPlanItem, type ImportResultDto, type ParsedRow } from '@rappen/core'

process.env['DATABASE_URL'] = inject('databaseUrl')

export const HEADER = { 'x-rappen': '1' }

export interface Person {
  get: (path: string) => Promise<{ status: number; body: any }>
  /** For answers that are no JSON. */
  raw: (path: string) => Promise<{ status: number; text: string; headers: Record<string, string> }>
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
      raw: (path) => request(app.getHttpServer()).get(`/api${path}`).set('Cookie', cookie),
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
  /** Wrong logins of one test must not slow down the next. */
  const forgetTries = () => prisma.loginTries.deleteMany()
  return { app, prisma, routes, forgetTries, seeded: seeded!, as, server: app.getHttpServer(), stop: () => app.close() }
}
export type World = Awaited<ReturnType<typeof startWorld>>

export const IBAN = 'CH2609000000000000001'

/** Two people with four accounts and no rows yet. */
export async function emptyHousehold(world: World) {
  const { clearAll } = await import('../src/demo/seed.js')
  const files = await import('../src/demo/files.js')
  const { prisma } = world
  await clearAll(prisma)
  const { id: householdId } = await prisma.household.create({ data: { name: 'Test' } })
  const user = (name: string) => prisma.user.create({ data: { householdId, name, email: `${name}@example.com`, passwordHash: 'x' } })
  const [l, m] = [await user('lea'), await user('marco')]
  const { createStandardCategories } = await import('../src/household/categories.service.js')
  await createStandardCategories(prisma, householdId)
  const account = async (name: string, kind: 'BANK' | 'CARD', ownerId: string | null, iban: string | null = null) =>
    (await prisma.account.create({ data: { householdId, name, kind, ownerId, iban, currency: 'CHF' } })).id
  const accounts: Record<string, string> = {
    joint: await account('Joint', 'BANK', null, IBAN), lea: await account('Lea', 'BANK', l.id),
    visa: await account('Visa', 'CARD', l.id), marco: await account('Marco', 'BANK', m.id),
  }
  const [lea, marco] = [await world.as('lea@example.com'), await world.as('marco@example.com')]

  const importCsv = (who: Person, name: string, rows: ParsedRow[], path = '/imports') => {
    const isCard = name === 'visa'
    const content = isCard ? files.toCardCsv(rows) : files.toBankCsv('x', rows)
    const plan = [{ accountId: accounts[name]!, mapping: guessMapping(content.toString('latin1'), 'windows-1252', { isCard }) }]
    return who.upload(path, [[`${name}.csv`, content]], plan)
  }
  const importCamt = (rows: ParsedRow[], path = '/imports', who = lea) => who.upload(path, [['joint.xml', files.toCamt053(IBAN, rows)]])
  const spending = async (month: string) => {
    const { totals } = (await lea.get(`/overview/${month}`)).body
    return totals.fixed + totals.flexible + totals.unsorted
  }
  const categoryId = async (key: string) => (await lea.get('/categories')).body.find((c: { key: string }) => c.key === key).id as string
  return { householdId, accounts, files, lea, marco, importCsv, importCamt, spending, categoryId }
}
export type EmptyHousehold = Awaited<ReturnType<typeof emptyHousehold>>

export const row = (date: string, amount: number, text: string, bankRef: string | null = null): ParsedRow => ({ date, amount, text, bankRef, currency: 'CHF' })
