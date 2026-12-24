import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest'
import { standardCategories } from '@rappen/core'

/**
 * The migration that gave every household the tree, as it ran on 23 December 2026. It never changes, so nothing here
 * comes from the code of today: the tree and its names are frozen, and the old database is filled with SQL.
 */
const BEFORE = '20261223000013_shared_costs'
const MIGRATION = '20261223000014_category_tree'
const LAST = '20261223000015_merchants_before_catalogue'
const PRISMA = path.resolve('node_modules/.bin/prisma')
interface Frozen { key: string; parentKey: string | null; name: string; kind: string; position: number; names: Record<'de' | 'it' | 'es' | 'fr', string> }
const TREE = JSON.parse(readFileSync(path.resolve('test/category-tree-2026-12-23.json'), 'utf8')) as Frozen[]
const FROZEN = TREE.map(({ names: _, ...c }) => c)

interface Category { id: string; key: string; name: string; kind: string; parentId: string | null; hidden: boolean; position: number; limit: number | null; eachOwn: boolean }
/** As the tree is written: everything by keys instead of ids. */
const asTree = (all: Category[]) => {
  const keys = new Map(all.map((c) => [c.id, c.key]))
  return all.map((c) => ({ key: c.key, parentKey: c.parentId ? keys.get(c.parentId)! : null, name: c.name, kind: c.kind, position: c.position }))
}

/** What every household got before the tree. */
const OLD = [
  'housing', 'health-insurance', 'other-insurance', 'phone-internet', 'energy', 'subscriptions', 'taxes', 'transport-pass', 'groceries', 'restaurants',
  'shopping', 'leisure', 'travel', 'transport', 'health', 'gifts', 'household', 'other', 'income', 'invested',
]

describe('a household that is there already', () => {
  let url: string
  let db: pg.Client
  let oldDir: string
  let admin: pg.Client

  /** Every migration up to this one, and no later one: those are not what this is about. */
  const migrateTo = (last: string) => {
    const all = path.resolve('prisma/migrations')
    for (const name of readdirSync(all)) if (name <= last || name.endsWith('.toml')) cpSync(path.join(all, name), path.join(oldDir, 'migrations', name), { recursive: true })
    deploy(path.join(oldDir, 'prisma.config.mjs'))
  }
  const deploy = (config?: string) => execFileSync(PRISMA, ['migrate', 'deploy', ...(config ? ['--config', config] : [])], { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' })

  beforeAll(async () => {
    const base = inject('databaseUrl')
    url = base.replace(/\/[^/]+$/, '/rappenspalter_migration_test')
    admin = new pg.Client({ connectionString: base })
    await admin.connect()
    await admin.query('drop database if exists rappenspalter_migration_test with (force)')
    await admin.query('create database rappenspalter_migration_test')
    oldDir = mkdtempSync(path.join(tmpdir(), 'rappen-old-'))
    writeFileSync(path.join(oldDir, 'prisma.config.mjs'), `export default ${JSON.stringify({ schema: path.resolve('prisma/schema.prisma'), migrations: { path: path.join(oldDir, 'migrations') }, datasource: { url } })}\n`)
    migrateTo(BEFORE)
    db = new pg.Client({ connectionString: url })
    await db.connect()
  }, 120_000)
  afterAll(async () => {
    await db?.end()
    await admin.query('drop database if exists rappenspalter_migration_test with (force)')
    await admin.end()
    rmSync(oldDir, { recursive: true, force: true })
  })

  const query = async <T = any>(text: string, values: unknown[] = []) => (await db.query(text, values)).rows as T[]
  /** By hand: the client of today knows columns that were not there yet. */
  const insert = async (table: string, row: Record<string, unknown>) => {
    const all: Record<string, unknown> = { id: randomUUID(), ...row }
    const columns = Object.keys(all)
    await query(`insert into "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) values (${columns.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(all))
    return all['id'] as string
  }
  const change = (id: string, column: string, value: unknown) => query(`update "Category" set "${column}" = $2 where id = $1`, [id, value])
  const categoriesOf = (householdId: string) => query<Category>('select * from "Category" where "householdId" = $1 order by position, name', [householdId])

  /** A household as it looked, with the given categories on top of the standard ones. */
  async function oldHousehold(name: string) {
    const householdId = await insert('Household', { name })
    const ids = new Map<string, string>()
    for (const [position, key] of OLD.entries()) {
      const main = TREE.find((c) => c.key === key)!
      ids.set(key, await insert('Category', { householdId, key, name: main.name, kind: main.kind, position }))
    }
    let position = OLD.length
    const make = async (label: string, data: { name: string; parent?: string; kind?: 'FIXED' | 'FLEXIBLE'; hidden?: boolean }) => {
      const parentId = data.parent ? ids.get(data.parent)! : null
      const kind = data.kind ?? (await query('select kind from "Category" where id = $1', [parentId]))[0].kind
      ids.set(label, await insert('Category', { householdId, key: `own-${householdId}-${label}`, name: data.name, kind, parentId, hidden: data.hidden ?? false, position: position++ }))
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
    await change(ids.get('groceries')!, 'name', 'Znüni')
    await change(ids.get('groceries')!, 'limit', 100_000)
    await change(ids.get('energy')!, 'hidden', true)
    await change(ids.get('household')!, 'eachOwn', true)

    const two = await oldHousehold('Two')
    await change(two.ids.get('other')!, 'name', 'Pets')
    await two.make('auto', { name: 'Auto und Motorrad', kind: 'FLEXIBLE' })
    await two.make('benzin', { name: 'Benzin', parent: 'transport' })

    // Rows and rules in what people made.
    const userId = await insert('User', { householdId, name: 'lea', email: 'lea@example.com', passwordHash: 'x' })
    const accountId = await insert('Account', { householdId, name: 'Joint', kind: 'BANK', currency: 'CHF' })
    for (const [i, label] of ['benzin', 'hotel', 'zahnarzt', 'dentist', 'tierarzt', 'pets', 'groceries', 'energy'].entries()) {
      const merchantId = await insert('Merchant', { householdId, key: label, name: label })
      const ruleId = await insert('Rule', { householdId, userId, merchantId, categoryId: ids.get(label)! })
      const amount = -1000 * (i + 1)
      // Together, because the database refuses a row without its parts.
      await query('begin')
      const transactionId = await insert('Transaction', { householdId, accountId, date: `2026-11-0${i + 1}`, amount, currency: 'CHF', rawText: label, merchantId, dedupeKey: label })
      await insert('Split', { transactionId, amount, categoryId: ids.get(label)!, source: 'RULE', ruleId })
      await query('commit')
    }
    await insert('Experiment', { householdId, title: 'x', categoryId: ids.get('travel')!, status: 'RUNNING', startMonth: '2026-11', watchedCategoryIds: [], excludedMonths: [], decidedOn: '2026-11-01' })

    // And the whole tree made by hand, one household in each language.
    const byHand: [string, string][] = []
    for (const language of ['de', 'it', 'es', 'fr'] as const) {
      const home = await oldHousehold(language)
      for (const { key, parentKey, kind, names } of TREE) {
        if (parentKey) await home.make(key, { name: names[language], parent: parentKey })
        else if (!home.ids.has(key)) await home.make(key, { name: names[language], kind: kind as 'FIXED' | 'FLEXIBLE' })
      }
      byHand.push([language, home.householdId])
    }
    const plain = await oldHousehold('Plain')
    const bare = await insert('Household', { name: 'Bare' })

    const facts = async () => ({
      rows: await query('select * from "Transaction" order by id'),
      splits: await query('select * from "Split" order by id'),
      rules: await query('select * from "Rule" order by id'),
      experiments: await query('select * from "Experiment"'),
    })
    /** As Month adds it up: by kind and main category. */
    const month = () => query('select c.kind, coalesce(c."parentId", c.id) as main, sum(s.amount)::int as amount from "Split" s join "Category" c on c.id = s."categoryId" group by 1, 2 order by 1, 2')
    const [before, monthBefore, ownBefore] = [await facts(), await month(), await categoriesOf(householdId)]
    expect(monthBefore.filter((m) => m.kind === 'FLEXIBLE').length).toBeGreaterThan(0)

    migrateTo(LAST)

    expect(await facts()).toEqual(before)
    expect(await month()).toEqual(monthBefore)
    // Only the shops of that moment are found by their old names.
    const marked = async () => (await query('select count(*)::int as n from "Merchant" where "beforeCatalogue"'))[0].n as number
    expect(await marked()).toBe(8)
    await insert('Merchant', { householdId, key: 'later', name: 'Later' })
    expect(await marked()).toBe(8)

    const after = await categoriesOf(householdId)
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
    const missing = (all: Category[]) => TREE.map((c) => c.key).filter((key) => !keys(all).includes(key))
    // A main of another kind with that name, and then none of its parts.
    expect(missing(after)).toEqual(['cash', 'cash.withdrawal', 'cash.abroad'])
    expect(new Set(keys(after)).size).toBe(keys(after).length)
    // What is added is visible, also under a hidden one: it comes back with its category.
    const under = (key: string) => after.filter((c) => c.parentId === after.find((m) => m.key === key)!.id)
    for (const key of ['energy', 'children']) expect(under(key).filter((c) => !c.key.startsWith('own-') && c.hidden)).toEqual([])
    expect(under('energy').length).toBeGreaterThan(1)
    expect(under('pets').map((c) => [c.key, c.kind, c.hidden])).toEqual([['pets.food', 'FLEXIBLE', false], ['pets.vet', 'FLEXIBLE', false], ['pets.care', 'FLEXIBLE', false]])
    // In the order of the tree, own ones after them.
    const standard = TREE.length
    for (const c of after) expect([c.key, c.position]).toEqual([c.key, c.key.startsWith('own-') ? expect.any(Number) : TREE.find((s) => s.key === c.key)!.position])
    expect(after.filter((c) => c.key.startsWith('own-')).every((c) => c.position >= standard)).toBe(true)
    const own = (all: Category[]) => all.filter((c) => c.key.startsWith('own-')).map((c) => c.id)
    expect(own(after)).toEqual(own(ownBefore).filter((id) => byId.get(id)!.key.startsWith('own-')))

    // "Other" is called Pets there: no second one, and none of its parts.
    const second = await categoriesOf(two.householdId)
    expect(missing(second)).toEqual(['pets', 'pets.food', 'pets.vet', 'pets.care'])
    expect(second.find((c) => c.id === two.ids.get('auto'))).toMatchObject({ key: 'car', name: 'Car and motorbike' })
    expect(second.find((c) => c.id === two.ids.get('benzin'))).toMatchObject({ name: 'Benzin' })

    // What the SQL lists is the tree, in every language.
    for (const [language, id] of byHand) expect(asTree(await categoriesOf(id)), language).toEqual(FROZEN)
    for (const id of [plain.householdId, bare]) expect(asTree(await categoriesOf(id))).toEqual(FROZEN)

    // Once more changes nothing.
    const all = () => query('select * from "Category" order by id')
    const once = await all()
    await db.query(readFileSync(path.resolve('prisma/migrations', MIGRATION, 'migration.sql'), 'utf8'))
    expect(await all()).toEqual(once)
  }, 120_000)
  it('has the categories of today after every migration', async () => {
    // Somebody added or renamed one? Then households that are there need a new migration, never a change of an old one.
    const [{ id }] = await query(`select id from "Household" where name = 'Plain'`)
    deploy()
    expect(asTree(await categoriesOf(id))).toEqual(standardCategories)
  }, 120_000)
})
