import type { Page } from '@playwright/test'
import { expect, inspect, PHONE, signIn, test } from './people.ts'

const HEADERS = { 'x-rappen': '1' }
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
const addPart = async (page: Page, key: string, name: string) => expect((await page.request.post('/api/categories', { data: { name, parentId: await idOf(page, key) }, headers: HEADERS })).status()).toBe(201)
const openRow = async (page: Page) => {
  await page.goto('/rows?month=2026-11')
  await page.getByRole('region').first().getByRole('button').first().click()
  await page.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  const picker = page.getByRole('dialog', { name: 'Pick a category' })
  await expect(picker.getByRole('combobox')).toBeFocused()
  return picker
}

test('the picker shows everything at once, subcategories next to their category', async ({ lea }) => {
  await addPart(lea, 'leisure', 'Cinema')
  await addPart(lea, 'leisure', 'Concerts')
  const picker = await openRow(lea)
  await expect(picker.getByRole('option', { name: 'Leisure', exact: true })).toBeVisible()
  await expect(picker.getByRole('option', { name: 'Leisure: Cinema' })).toHaveText('Cinema')
  await expect(picker.getByRole('option', { selected: true })).toHaveCount(1)
  await look(lea, 'picker')
  // On a phone everything but the last lines fits without scrolling.
  await lea.setViewportSize(PHONE)
  await expect(picker.getByRole('option', { name: 'Housing', exact: true })).toBeInViewport()
  await picker.getByRole('option', { name: 'Leisure: Cinema' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Leisure: Cinema.')
  // Escape closes only what is on top.
  await lea.getByRole('dialog').getByRole('button', { name: 'Category: Leisure: Cinema' }).click()
  await expect(picker.getByRole('combobox')).toBeFocused()
  await lea.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(lea.getByRole('dialog')).toBeVisible()
  // So does a click beside it.
  await lea.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  await expect(picker).toBeVisible()
  await lea.mouse.click(5, 5)
  await expect(picker).toHaveCount(0)
  await expect(lea.getByRole('dialog').getByRole('button', { name: /^Category:/ })).toBeFocused()
  await lea.keyboard.press('Escape')
  await expect(lea.getByRole('dialog')).toHaveCount(0)
})

test('searching and picking without a mouse', async ({ lea }) => {
  const picker = await openRow(lea)
  await expect(picker.getByRole('combobox')).toBeFocused()
  await lea.keyboard.type('insur')
  await expect(picker.getByRole('option')).toHaveText([/Other insurance/, /Health insurance/])
  await look(lea, 'picker with results')
  await lea.keyboard.press('ArrowDown')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('dialog')).toContainText('goes to Health insurance.')
  // Without a word, the arrows follow what the eye sees.
  await lea.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  await expect(picker.getByRole('combobox')).toBeFocused()
  await lea.keyboard.type('gro')
  await lea.keyboard.press('Enter')
  await lea.getByRole('dialog').getByRole('button', { name: 'Category: Groceries' }).click()
  await expect(picker.getByRole('combobox')).toBeFocused()
  const active = picker.locator('[data-active=true]')
  const before = (await picker.getByRole('option', { name: 'Groceries' }).boundingBox())!
  await lea.keyboard.press('ArrowDown')
  const below = (await active.boundingBox())!
  expect([below.y > before.y, Math.abs(below.x - before.x) < 2]).toEqual([true, true])
})

test('a common thing leads to its category, and can become a subcategory on the spot', async ({ lea }) => {
  const picker = await openRow(lea)
  await lea.keyboard.type('pharm')
  await expect(picker.getByRole('option')).toHaveCount(2)
  await expect(picker.getByRole('option').first()).toContainText('Health')
  await picker.getByRole('option', { name: 'Add Health: Pharmacy' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Health: Pharmacy.')
})

test('a category that is missing is added while sorting', async ({ lea }) => {
  const picker = await openRow(lea)
  await lea.keyboard.type('Beekeeping')
  await expect(picker.getByRole('option')).toHaveCount(0)
  await look(lea, 'picker without results')
  await picker.getByRole('button', { name: 'Add as flexible' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Beekeeping.')
})

test('the filter of the rows uses the same picker and adds nothing', async ({ lea }) => {
  await lea.goto('/rows')
  await lea.getByRole('button', { name: 'Category: All categories' }).click()
  const picker = lea.getByRole('dialog')
  await expect(picker.getByRole('option', { name: 'Not sorted yet' })).toBeVisible()
  await lea.keyboard.type('Skydiving')
  await expect(picker.getByRole('button', { name: /^Add as/ })).toHaveCount(0)
  await picker.getByRole('combobox').fill('groc')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Groceries')
  await lea.getByRole('button', { name: 'Category: Groceries' }).click()
  await lea.getByRole('dialog').getByRole('option', { name: 'All categories' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Rows')
})

test('with a finger the list stays free of the keyboard', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: PHONE })
  const page = await context.newPage()
  await signIn(page, 'lea')
  await page.goto('/rows')
  await page.getByRole('button', { name: /^Category:/ }).tap()
  const picker = page.getByRole('dialog')
  await expect(picker).toBeFocused()
  await picker.getByRole('option', { name: 'Groceries' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Groceries')
  await context.close()
})

test('a saving is measured for a whole category, so only those are offered', async ({ lea }) => {
  await lea.goto('/savings')
  await lea.getByRole('button', { name: 'Try something of your own' }).click()
  await lea.getByRole('dialog').getByRole('button', { name: /^Which category should shrink/ }).click()
  const picker = lea.getByRole('dialog', { name: 'Pick a category' })
  await expect(picker.getByRole('option', { name: 'Leisure', exact: true })).toBeVisible()
  await expect(picker.getByRole('option', { name: /: / })).toHaveCount(0)
  await expect(picker.getByRole('option', { name: /Income|Invested/ })).toHaveCount(0)
  await picker.getByRole('option', { name: 'Leisure', exact: true }).click()
  await expect(lea.getByRole('dialog').getByRole('button', { name: 'Which category should shrink?: Leisure' })).toBeVisible()
})
