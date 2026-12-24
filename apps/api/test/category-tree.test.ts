import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import pg from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest'
import { CATEGORY_TREE, type CategoryKey, categoryName, type Language, standardCategories } from '@rappen/core'
import { emptyHousehold, HEADER, startWorld, type World } from './world.js'

const MIGRATION = '20261223000014_category_tree'
const PRISMA = path.resolve('node_modules/.bin/prisma')

interface Category { id: string; key: string; name: string; kind: string; parentId: string | null; hidden: boolean; position: number; limit: number | null; eachOwn: boolean }
const categoriesOf = (world: World, householdId: string) =>
  world.prisma.category.findMany({ where: { householdId }, orderBy: [{ position: 'asc' }, { name: 'asc' }] }) as Promise<Category[]>
/** As the tree is written: everything by keys instead of ids. */
const asTree = (all: Category[]) => {
  const keys = new Map(all.map((c) => [c.id, c.key]))
  return all.map((c) => ({ key: c.key, parentKey: c.parentId ? keys.get(c.parentId)! : null, name: c.name, kind: c.kind, position: c.position }))
}

describe('a new household', () => {
  let world: World
  beforeAll(async () => { world = await startWorld(false) })
  afterAll(() => world.stop())

  it('has exactly the tree, whether it comes from the setup or from a test', async () => {
    const { clearAll } = await import('../src/demo/seed.js')
    await clearAll(world.prisma)
    await world.forgetTries()
    await request(world.server).post('/api/setup').set(HEADER).send({ name: 'Anna', email: 'anna@example.com', password: 'a long password', partnerName: 'Ben' }).expect(204)
    const { id } = await world.prisma.household.findFirstOrThrow()
    expect(asTree(await categoriesOf(world, id))).toEqual(standardCategories)
    const home = await emptyHousehold(world)
    expect(asTree(await categoriesOf(world, home.householdId))).toEqual(standardCategories)
  })

  describe('in German', () => {
    let home: Awaited<ReturnType<typeof emptyHousehold>>
    beforeEach(async () => {
      home = await emptyHousehold(world)
      await home.lea.send('put', '/auth/language', { language: 'de' })
    })
    const add = async (name: string, key: string) => home.lea.send('post', '/categories', { name, parentId: await home.categoryId(key) })

    it('takes no second category that reads the same as one that is there', async () => {
      // A word that was never suggested, so only the tree knows that it is taken.
      expect((await add('Strom', 'energy')).body).toEqual({ code: 'name-taken' })
      expect((await add('Benzin', 'car')).body).toEqual({ code: 'name-taken' })
      const made = await add('Solarstrom', 'energy')
      expect(made.status).toBe(201)
      expect((await home.lea.send('put', `/categories/${made.body.id}`, { name: 'strom', hidden: false })).body).toEqual({ code: 'name-taken' })
    })

    it('keeps Fuel under Transport, made before the tree, reading Benzin', async () => {
      const made = await add('Benzin', 'transport')
      expect([made.status, made.body.name]).toEqual([201, 'Benzin'])
      expect((await home.marco.get('/categories')).body.find((c: Category) => c.id === made.body.id).name).toBe('Fuel')
    })

    it('renames a standard subcategory, and gives it its name back', async () => {
      const id = await home.categoryId('car.fuel')
      const names = async () => (await home.marco.get('/categories')).body.find((c: Category) => c.id === id).name
      await home.lea.send('put', `/categories/${id}`, { name: 'Sprit', hidden: false }).then((a) => expect(a.status).toBe(204))
      expect(await names()).toBe('Sprit')
      await home.lea.send('put', `/categories/${id}`, { name: 'Benzin', hidden: false })
      expect(await names()).toBe('Fuel')
    })

    it('gives a category its own name back although the English one is taken', async () => {
      // As the update leaves it when "Haustiere" stood beside their own "Pets".
      const id = await home.categoryId('pets')
      await world.prisma.category.update({ where: { id }, data: { name: 'Haustiere' } })
      await world.prisma.category.create({ data: { householdId: home.householdId, key: 'own-pets', name: 'Pets', kind: 'FIXED', position: 999 } })
      for (const name of ['Tiere', 'Haustiere']) expect((await home.lea.send('put', `/categories/${id}`, { name, hidden: false })).status, name).toBe(204)
      expect(await world.prisma.category.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Haustiere' })
    })

    it('can hide a leftover that reads like a standard one', async () => {
      // As the update leaves it when there were both "Dentist" and "Zahnarzt".
      const parentId = await home.categoryId('health')
      const { id } = await world.prisma.category.create({ data: { householdId: home.householdId, key: 'own-left', name: 'Zahnarzt', kind: 'FLEXIBLE', parentId, position: 999 } })
      expect((await home.lea.send('put', `/categories/${id}`, { name: 'Zahnarzt', hidden: true })).status).toBe(204)
      expect(await world.prisma.category.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Zahnarzt', hidden: true })
    })
  })
})

/** What every household got before the tree. */
const OLD = [
  'housing', 'health-insurance', 'other-insurance', 'phone-internet', 'energy', 'subscriptions', 'taxes', 'transport-pass', 'groceries', 'restaurants',
  'shopping', 'leisure', 'travel', 'transport', 'health', 'gifts', 'household', 'other', 'income', 'invested',
]

describe('a household that is there already', () => {
  let world: World
  let url: string
  let oldDir: string
  let admin: pg.Client

  const deploy = (config?: string) => execFileSync(PRISMA, ['migrate', 'deploy', ...(config ? ['--config', config] : [])], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' })

  beforeAll(async () => {
    const base = inject('databaseUrl')
    url = base.replace(/\/[^/]+$/, '/rappenspalter_migration_test')
    admin = new pg.Client({ connectionString: base })
    await admin.connect()
    await admin.query('drop database if exists rappenspalter_migration_test with (force)')
    await admin.query('create database rappenspalter_migration_test')
    // The database as it was: every migration before the tree.
    oldDir = mkdtempSync(path.join(tmpdir(), 'rappen-old-'))
    const all = path.resolve('prisma/migrations')
    for (const name of readdirSync(all)) if (name < MIGRATION || name.endsWith('.toml')) cpSync(path.join(all, name), path.join(oldDir, 'migrations', name), { recursive: true })
    const config = path.join(oldDir, 'prisma.config.mjs')
    writeFileSync(config, `export default ${JSON.stringify({ schema: path.resolve('prisma/schema.prisma'), migrations: { path: path.join(oldDir, 'migrations') }, datasource: { url } })}\n`)
    deploy(config)
    process.env['DATABASE_URL'] = url
    world = await startWorld(false)
  }, 120_000)
  afterAll(async () => {
    await world?.stop()
    process.env['DATABASE_URL'] = inject('databaseUrl')
    await admin.query('drop database if exists rappenspalter_migration_test with (force)')
    await admin.end()
    rmSync(oldDir, { recursive: true, force: true })
  })

  /** A household as it looked, with the given categories on top of the standard ones. */
  async function oldHousehold(name: string) {
    const { id: householdId } = await world.prisma.household.create({ data: { name } })
    const ids = new Map<string, string>()
    for (const [position, key] of OLD.entries()) {
      const main = standardCategories.find((c) => c.key === key)!
      ids.set(key, (await world.prisma.category.create({ data: { householdId, key, name: main.name, kind: main.kind, position } })).id)
    }
    let position = OLD.length
    const make = async (label: string, data: { name: string; parent?: string; kind?: 'FIXED' | 'FLEXIBLE'; hidden?: boolean }) => {
      const parentId = data.parent ? ids.get(data.parent)! : null
      const kind = data.kind ?? (await world.prisma.category.findUniqueOrThrow({ where: { id: parentId! } })).kind
      const made = await world.prisma.category.create({ data: { householdId, key: `own-${householdId}-${label}`, name: data.name, kind, parentId, hidden: data.hidden ?? false, position: position++ } })
      ids.set(label, made.id)
      return made.id
    }
    return { householdId, ids, make }
  }

  it('keeps everything people made, and gets the rest', async () => {
    const one = await oldHousehold('One')
    const { householdId, ids, make } = one
    await make('benzin', { name: 'Benzin', parent: 'transport' })
    await make('fuel', { name: 'Fuel', parent: 'leisure' })
    await make('hotel', { name: 'Hotel', parent: 'travel' })
    await make('zahnarzt', { name: 'Zahnarzt', parent: 'health' })
    await make('dentist', { name: 'Dentist', parent: 'health' })
    await make('apotheke', { name: 'APOTHEKE', parent: 'health' })
    await make('arzt', { name: 'doctor', parent: 'health', hidden: true })
    await make('strom', { name: 'ÉLECTRICITÉ', parent: 'energy' })
    await make('geschenke', { name: 'Geschenke', parent: 'gifts' })
    await make('sold', { name: 'Things sold', parent: 'income' })
    await make('drogueria', { name: 'Droguería', parent: 'health' })
    await make('haustiere', { name: 'Haustiere', kind: 'FLEXIBLE' })
    await make('tierarzt', { name: 'Tierarzt', parent: 'haustiere' })
    await make('pets', { name: 'Pets', kind: 'FIXED' })
    await make('kinder', { name: 'enfants', kind: 'FLEXIBLE', hidden: true })
    await make('windeln', { name: 'Windeln', parent: 'kinder' })
    await make('bar', { name: 'Cash', kind: 'FIXED' })
    await world.prisma.category.update({ where: { id: ids.get('groceries')! }, data: { name: 'Znüni', limit: 100_000 } })
    await world.prisma.category.update({ where: { id: ids.get('energy')! }, data: { hidden: true } })
    await world.prisma.category.update({ where: { id: ids.get('household')! }, data: { eachOwn: true } })

    const two = await oldHousehold('Two')
    await world.prisma.category.update({ where: { id: two.ids.get('other')! }, data: { name: 'Pets' } })
    await two.make('auto', { name: 'Auto und Motorrad', kind: 'FLEXIBLE' })
    await two.make('benzin', { name: 'Benzin', parent: 'transport' })

    // Rows and rules in what people made.
    const user = await world.prisma.user.create({ data: { householdId, name: 'lea', email: 'lea@example.com', passwordHash: 'x' } })
    await world.prisma.user.create({ data: { householdId, name: 'marco', email: 'marco@example.com', passwordHash: 'x' } })
    const account = await world.prisma.account.create({ data: { householdId, name: 'Joint', kind: 'BANK', currency: 'CHF' } })
    for (const [i, label] of ['benzin', 'hotel', 'zahnarzt', 'dentist', 'tierarzt', 'pets', 'groceries', 'energy'].entries()) {
      const merchantId = `${householdId}-${label}`
      // By hand: the client already knows a column that is not there yet.
      await world.prisma.$executeRaw`INSERT INTO "Merchant" ("id", "householdId", "key", "name") VALUES (${merchantId}, ${householdId}, ${label}, ${label})`
      const rule = await world.prisma.rule.create({ data: { householdId, userId: user.id, merchantId, categoryId: ids.get(label)! } })
      await world.prisma.transaction.create({
        data: {
          householdId, accountId: account.id, date: `2026-11-0${i + 1}`, amount: -1000 * (i + 1), currency: 'CHF', rawText: label, merchantId, dedupeKey: label,
          splits: { create: [{ amount: -1000 * (i + 1), categoryId: ids.get(label)!, source: 'RULE', ruleId: rule.id }] },
        },
      })
    }
    await world.prisma.experiment.create({ data: { householdId, title: 'x', categoryId: ids.get('travel')!, status: 'RUNNING', startMonth: '2026-11', watchedCategoryIds: [], decidedOn: '2026-11-01' } })

    // And the whole tree made by hand, one household in each language.
    const byHand: [Language, string][] = []
    for (const language of ['de', 'it', 'es', 'fr'] as const) {
      const home = await oldHousehold(language)
      for (const main of CATEGORY_TREE) {
        if (!home.ids.has(main.key)) await home.make(main.key, { name: categoryName(main.key, language), kind: main.kind as 'FIXED' | 'FLEXIBLE' })
        for (const part of main.parts) await home.make(`${main.key}.${part.key}`, { name: categoryName(`${main.key}.${part.key}` as CategoryKey, language), parent: main.key })
      }
      byHand.push([language, home.householdId])
    }
    const plain = await oldHousehold('Plain')
    const { id: bare } = await world.prisma.household.create({ data: { name: 'Bare' } })

    const facts = async () => ({
      rows: await world.prisma.transaction.findMany({ orderBy: { id: 'asc' } }),
      splits: await world.prisma.split.findMany({ orderBy: { id: 'asc' } }),
      rules: await world.prisma.rule.findMany({ orderBy: { id: 'asc' } }),
      experiments: await world.prisma.experiment.findMany(),
    })
    const lea = await world.as('lea@example.com')
    const month = async () => {
      const { totals, breakdown, history } = (await lea.get('/overview/2026-11')).body
      return { totals, history, breakdown: breakdown.map((b: any) => `${b.categoryId}:${b.amount}`).sort() }
    }
    const [before, monthBefore, ownBefore] = [await facts(), await month(), await categoriesOf(world, householdId)]
    expect(monthBefore.totals.flexible).toBeGreaterThan(0)

    deploy()

    expect(await facts()).toEqual(before)
    expect(await month()).toEqual(monthBefore)
    // Only the shops of that moment are found by their old names.
    expect(await world.prisma.merchant.count({ where: { beforeCatalogue: true } })).toBe(8)
    expect((await world.prisma.merchant.create({ data: { householdId, key: 'later', name: 'Later' } })).beforeCatalogue).toBe(false)

    const after = await categoriesOf(world, householdId)
    const byId = new Map(after.map((c) => [c.id, c]))
    // Nothing is gone, and nothing but keys, translated names and positions changed.
    for (const old of ownBefore) {
      const now = byId.get(old.id)!
      expect([now.kind, now.parentId, now.hidden, now.limit, now.eachOwn]).toEqual([old.kind, old.parentId, old.hidden, old.limit, old.eachOwn])
    }
    const is = (label: string) => {
      const { key, name } = byId.get(ids.get(label)!)!
      return [key.startsWith('own-') ? 'own' : key, name]
    }
    expect(['benzin', 'fuel', 'hotel', 'zahnarzt', 'dentist', 'apotheke', 'arzt', 'strom'].map(is)).toEqual([
      ['own', 'Benzin'], ['own', 'Fuel'], ['travel.hotel', 'Hotel'], ['own', 'Zahnarzt'], ['health.dentist', 'Dentist'],
      ['health.pharmacy', 'Pharmacy'], ['health.doctor', 'Doctor'], ['energy.electricity', 'Electricity'],
    ])
    expect(['geschenke', 'sold', 'drogueria'].map(is)).toEqual([['gifts.presents', 'Presents'], ['income.sales', 'Sold items'], ['own', 'Droguería']])
    // "Pets" is taken by one of their own, so theirs keeps its German name. It is the standard one all the same.
    expect(['haustiere', 'tierarzt', 'pets', 'kinder', 'windeln', 'bar', 'groceries'].map(is)).toEqual([
      ['pets', 'Haustiere'], ['pets.vet', 'Vet'], ['own', 'Pets'], ['children', 'Children'], ['own', 'Windeln'], ['own', 'Cash'], ['groceries', 'Znüni'],
    ])

    const keys = (all: Category[]) => all.map((c) => c.key).filter((key) => !key.startsWith('own-'))
    const missing = (all: Category[]) => standardCategories.map((c) => c.key).filter((key) => !keys(all).includes(key))
    // A main of another kind with that name, and then none of its parts.
    expect(missing(after)).toEqual(['cash', 'cash.withdrawal', 'cash.abroad'])
    expect(new Set(keys(after)).size).toBe(keys(after).length)
    // What is added is visible, also under a hidden one: it comes back with its category.
    const under = (key: string) => after.filter((c) => c.parentId === after.find((m) => m.key === key)!.id)
    for (const key of ['energy', 'children']) expect(under(key).filter((c) => !c.key.startsWith('own-') && c.hidden)).toEqual([])
    expect(under('energy').length).toBeGreaterThan(1)
    expect(under('pets').map((c) => [c.key, c.kind, c.hidden])).toEqual([['pets.food', 'FLEXIBLE', false], ['pets.vet', 'FLEXIBLE', false], ['pets.care', 'FLEXIBLE', false]])
    // In the order of the tree, own ones after them.
    const standard = standardCategories.length
    for (const c of after) expect([c.key, c.position]).toEqual([c.key, c.key.startsWith('own-') ? expect.any(Number) : standardCategories.find((s) => s.key === c.key)!.position])
    expect(after.filter((c) => c.key.startsWith('own-')).every((c) => c.position >= standard)).toBe(true)
    const own = (all: Category[]) => all.filter((c) => c.key.startsWith('own-')).map((c) => c.id)
    expect(own(after)).toEqual(own(ownBefore).filter((id) => byId.get(id)!.key.startsWith('own-')))

    // "Other" is called Pets there: no second one, and none of its parts.
    const second = await categoriesOf(world, two.householdId)
    expect(missing(second)).toEqual(['pets', 'pets.food', 'pets.vet', 'pets.care'])
    expect(second.find((c) => c.id === two.ids.get('auto'))).toMatchObject({ key: 'car', name: 'Car and motorbike' })
    expect(second.find((c) => c.id === two.ids.get('benzin'))).toMatchObject({ name: 'Benzin' })

    // What the SQL lists is the tree, in every language.
    for (const [language, id] of byHand) expect(asTree(await categoriesOf(world, id)), language).toEqual(standardCategories)
    for (const id of [plain.householdId, bare]) expect(asTree(await categoriesOf(world, id))).toEqual(standardCategories)

    // Once more changes nothing.
    const all = () => world.prisma.category.findMany({ orderBy: { id: 'asc' } })
    const once = await all()
    const client = new pg.Client({ connectionString: url })
    await client.connect()
    await client.query(readFileSync(path.resolve('prisma/migrations', MIGRATION, 'migration.sql'), 'utf8')).finally(() => client.end())
    expect(await all()).toEqual(once)
  }, 120_000)
})
