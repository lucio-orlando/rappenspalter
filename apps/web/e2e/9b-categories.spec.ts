import type { Page } from '@playwright/test'
import { expect, inspect, PHONE, test } from './people.ts'

const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [PHONE, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
const idOf = async (page: Page, key: string) => ((await (await page.request.get('/api/categories')).json()) as { id: string; key: string }[]).find((c) => c.key === key)!.id
const save = (page: Page, name: string | RegExp) => page.getByRole('dialog').getByRole('button', { name }).click()

test('own categories and subcategories: add, rename, hide', async ({ lea, marco, problems }) => {
  await lea.goto('/household')
  await lea.getByRole('link', { name: 'Change categories' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Categories')
  await look(lea, 'categories')

  await lea.getByRole('button', { name: 'Add a category' }).click()
  await lea.getByLabel('Name').fill('travel')
  await save(lea, 'Add')
  await expect(lea.getByRole('dialog').getByRole('alert')).toHaveText('There is already a category with this name here.')
  // The browser itself reports every refused request.
  expect(problems.splice(0).join()).toContain('409')
  await look(lea, 'new category')
  await lea.getByLabel('Name').fill('Dog')
  await lea.getByText('Fixed', { exact: true }).last().click()
  await save(lea, 'Add')
  await expect(lea.getByRole('region', { name: 'Fixed' }).getByRole('button', { name: /^Dog/ })).toBeVisible()

  await lea.getByRole('button', { name: 'Travel', exact: true }).click()
  await look(lea, 'one category')
  await save(lea, 'Add a subcategory')
  await lea.getByLabel('Name').fill('Hotel')
  await save(lea, 'Add')
  await expect(lea.getByRole('button', { name: 'Hotel', exact: true })).toBeVisible()

  await lea.getByRole('button', { name: /^Dog/ }).click()
  await lea.getByLabel('Name').fill('Bello')
  await save(lea, 'Save')
  await lea.getByRole('button', { name: /^Bello/ }).click()
  await save(lea, 'Hide it')
  await expect(lea.getByRole('button', { name: 'Bello Hidden' })).toBeVisible()

  // The partner has the same ones, and hidden ones are not offered.
  await marco.goto('/rows')
  await marco.getByRole('region').first().getByRole('button').first().click()
  const options = await marco.getByRole('dialog').getByLabel('Category').locator('option').allTextContents()
  expect(options).toContain('Travel: Hotel')
  expect(options).not.toContain('Bello')
})

test('a name as long as it can be, in one word', async ({ lea }) => {
  const name = 'Tierarztkostenrückerstattungsantragsgeld'
  expect((await lea.request.post('/api/categories', { data: { name, parentId: await idOf(lea, 'health') }, headers: { 'x-rappen': '1' } })).status()).toBe(201)
  await lea.goto('/categories')
  await expect(lea.getByRole('button', { name })).toBeVisible()
  await look(lea, 'a very long name')
  await lea.getByRole('button', { name }).click()
  await look(lea, 'a very long name, open')
})

test('a subcategory shows up when its category is opened', async ({ lea }) => {
  const travel = await idOf(lea, 'travel')
  expect((await lea.request.post('/api/categories', { data: { name: 'Flights', parentId: travel }, headers: { 'x-rappen': '1' } })).status()).toBe(201)
  await lea.goto(`/rows?category=${travel}`)
  await lea.getByRole('region').first().getByRole('button').first().click()
  await lea.getByRole('dialog').getByLabel('Category').selectOption({ label: 'Travel: Flights' })
  // A name somebody chose is written the way they wrote it, also inside a sentence.
  await expect(lea.getByRole('dialog')).toContainText('goes to Travel: Flights.')
  await lea.getByRole('dialog').getByRole('button', { name: 'Only this one' }).click()
  const parts = lea.getByRole('list', { name: 'Subcategories' })
  await expect(parts.getByRole('link', { name: /^Flights/ })).toBeVisible()
  await look(lea, 'rows with parts')
  await parts.getByRole('link', { name: /^Flights/ }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Travel: Flights')
  await expect(parts).toHaveCount(0)
})

test('invested money stays part of what is kept', async ({ lea }) => {
  await lea.goto('/')
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('You kept')
  const rows = ((await (await lea.request.get('/api/transactions?month=2026-11')).json()) as { rows: { id: string; type: string; amount: number; visibility: string }[] }).rows
  const row = rows.find((r) => r.type === 'normal' && r.amount < -2000 && r.visibility === 'SHARED')!
  await lea.request.post('/api/transactions/category', { data: { ids: [row.id], categoryId: await idOf(lea, 'invested'), scope: 'one' }, headers: { 'x-rappen': '1' } })
  await lea.goto('/month/2026-11')
  const line = lea.getByRole('link', { name: /invested|investments/ })
  await expect(line).toBeVisible()
  await look(lea, 'month with investments')
  await line.click()
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Invested')
})
