import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emptyHousehold, type EmptyHousehold, row, startWorld, type World } from './world.js'

let world: World
let home: EmptyHousehold
beforeAll(async () => { world = await startWorld(false) })
afterAll(() => world.stop())
beforeEach(async () => { home = await emptyHousehold(world) })

const speak = (language: string, who = home.lea) => who.send('put', '/auth/language', { language })
const names = async (who = home.lea) => (await who.get('/categories')).body.map((c: any) => c.name) as string[]

describe('a language for each person', () => {
  it('is English until somebody chooses another, and only for that person', async () => {
    expect((await home.lea.get('/auth/me')).body.language).toBe('en')
    expect((await speak('de')).status).toBe(204)
    expect((await home.lea.get('/auth/me')).body.language).toBe('de')
    expect((await home.marco.get('/auth/me')).body.language).toBe('en')
    expect((await speak('xx')).status).toBe(400)
  })
  it('names the standard categories, and leaves own ones alone', async () => {
    await home.marco.send('post', '/categories', { name: 'Bello', parentId: null, kind: 'FLEXIBLE' })
    await speak('de')
    expect(await names()).toEqual(expect.arrayContaining(['Lebensmittel', 'Krankenkasse', 'Bello']))
    expect(await names()).not.toContain('Groceries')
    expect(await names(home.marco)).toContain('Groceries')
  })
  it('hiding a category or saving it unchanged does not freeze its name', async () => {
    await speak('de')
    const id = await home.categoryId('groceries')
    await home.lea.send('put', `/categories/${id}/hidden`, { hidden: true })
    await home.lea.send('put', `/categories/${id}`, { name: 'Lebensmittel' })
    expect(await names(home.marco)).toContain('Groceries')
    await home.lea.send('put', `/categories/${id}`, { name: 'Znüni' })
    expect(await names(home.marco)).toContain('Znüni')
  })
  it('a suggested subcategory is there for both, and only once', async () => {
    await speak('de')
    const parentId = await home.categoryId('transport')
    const made = await home.lea.send('post', '/categories', { name: 'Benzin', parentId })
    expect(made.body.name).toBe('Benzin')
    expect(await names(home.marco)).toContain('Fuel')
    expect((await home.marco.send('post', '/categories', { name: 'Fuel', parentId })).status).toBe(409)
    expect((await home.lea.send('post', '/categories', { name: 'Lebensmittel', parentId: null, kind: 'FIXED' })).status).toBe(409)
  })
  it('reaches ideas, unknown shops and the file for the tax return', async () => {
    await speak('de')
    await home.importCsv(home.lea, 'lea', [row('2026-11-05', -30000, 'STEUERAMT AARAU'), row('2026-11-06', -2000, 'MIGROS AARAU')])
    const { rows } = (await home.lea.get('/transactions')).body
    expect(rows.map((r: any) => r.merchantName)).toEqual(['Migros', 'Steueramt'])
    const { text } = await home.lea.raw('/transactions/export')
    const [header, first] = text.replace('\uFEFF', '').split('\r\n')
    expect(header).toBe('Datum;Geschäft;Kategorie;Betrag;Währung;Konto;Art;Sichtbar für;Banktext')
    expect(first).toContain('Steueramt;Steuern: Kantons- und Gemeindesteuer;-300.00')
    expect(first).toContain(';Buchung;Beide;')
    expect((await home.marco.raw('/transactions/export')).text).toContain('Date;Shop;Category')
  })
})
