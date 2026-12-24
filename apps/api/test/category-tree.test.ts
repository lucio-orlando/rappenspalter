import request from 'supertest'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { standardCategories } from '@rappen/core'
import { emptyHousehold, HEADER, startWorld, type World } from './world.js'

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
      expect((await home.lea.send('put', `/categories/${made.body.id}`, { name: 'strom' })).body).toEqual({ code: 'name-taken' })
    })

    it('keeps Fuel under Transport, made before the tree, reading Benzin', async () => {
      const made = await add('Benzin', 'transport')
      expect([made.status, made.body.name]).toEqual([201, 'Benzin'])
      expect((await home.marco.get('/categories')).body.find((c: Category) => c.id === made.body.id).name).toBe('Fuel')
    })

    it('renames a standard subcategory, and gives it its name back', async () => {
      const id = await home.categoryId('car.fuel')
      const names = async () => (await home.marco.get('/categories')).body.find((c: Category) => c.id === id).name
      await home.lea.send('put', `/categories/${id}`, { name: 'Sprit' }).then((a) => expect(a.status).toBe(204))
      expect(await names()).toBe('Sprit')
      await home.lea.send('put', `/categories/${id}`, { name: 'Benzin' })
      expect(await names()).toBe('Fuel')
    })

    it('gives a category its own name back although the English one is taken', async () => {
      // As the update leaves it when "Haustiere" stood beside their own "Pets".
      const id = await home.categoryId('pets')
      await world.prisma.category.update({ where: { id }, data: { name: 'Haustiere' } })
      await world.prisma.category.create({ data: { householdId: home.householdId, key: 'own-pets', name: 'Pets', kind: 'FIXED', position: 999 } })
      for (const name of ['Tiere', 'Haustiere']) expect((await home.lea.send('put', `/categories/${id}`, { name })).status, name).toBe(204)
      expect(await world.prisma.category.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Haustiere' })
    })

    it('can hide a leftover that reads like a standard one', async () => {
      // As the update leaves it when there were both "Dentist" and "Zahnarzt".
      const parentId = await home.categoryId('health')
      const { id } = await world.prisma.category.create({ data: { householdId: home.householdId, key: 'own-left', name: 'Zahnarzt', kind: 'FLEXIBLE', parentId, position: 999 } })
      expect((await home.lea.send('put', `/categories/${id}/hidden`, { hidden: true })).status).toBe(204)
      expect(await world.prisma.category.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Zahnarzt', hidden: true })
    })
  })
})
