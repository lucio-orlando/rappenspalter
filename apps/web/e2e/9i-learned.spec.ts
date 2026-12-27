import type { Page } from '@playwright/test'
import { expect, inspect, layout, PHONE, pickCategory, settled, signIn, test } from './people.ts'

interface Rule { id: string; merchantName: string; categoryId: string; mine: boolean; rows: number }
const rules = async (page: Page) => (await (await page.request.get('/api/rules')).json()) as Rule[]

test('the household only says how much was learned, and leads to the list', async ({ lea }) => {
  await lea.goto('/household')
  await expect(lea.getByText(`${(await rules(lea)).length} shops sort themselves.`)).toBeVisible()
  await lea.getByRole('link', { name: /^What the app has learned/ }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('What the app has learned')
  await inspect(lea, 'learned')
})

test('a shop can go somewhere else, with everything it sorted, and back again', async ({ lea }) => {
  const rule = (await rules(lea)).find((r) => r.mine && r.merchantName === 'Berghaus Alpstein')!
  await lea.goto('/learned')
  // Earlier evenings may have taught so many that the list is folded.
  await lea.getByRole('searchbox').fill(rule.merchantName)
  await lea.getByRole('button', { name: rule.merchantName }).click()
  const dialog = lea.getByRole('dialog', { name: rule.merchantName })
  await expect(dialog.getByRole('button', { name: 'Save' })).toHaveCount(0)
  await pickCategory(dialog.getByRole('button', { name: /^Goes to/ }), 'Leisure')
  await inspect(lea, 'a learned shop')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByText('Berghaus Alpstein now goes to Leisure.')).toBeVisible()
  expect((await rules(lea)).find((r) => r.id === rule.id)!.categoryId).not.toBe(rule.categoryId)
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => (await rules(lea)).find((r) => r.id === rule.id)!.categoryId).toBe(rule.categoryId)
})

test('what the partner taught can be looked at, not changed', async ({ lea }) => {
  const theirs = (await rules(lea)).find((r) => !r.mine)!
  await lea.goto('/learned')
  // Earlier evenings may have taught so many that the list is folded.
  await lea.getByRole('searchbox').fill(theirs.merchantName)
  await lea.getByRole('button', { name: theirs.merchantName }).click()
  const dialog = lea.getByRole('dialog', { name: theirs.merchantName })
  await expect(dialog).toContainText('Marco taught this')
  await expect(dialog.getByRole('button', { name: 'Forget' })).toHaveCount(0)
  await dialog.getByRole('link', { name: 'See its rows' }).click()
  await expect(lea).toHaveURL(/\/rows\?merchant=/)
})

test('two hundred shops stay easy to look through', async ({ guest }) => {
  await signIn(guest, 'lea')
  const own = await rules(guest)
  const kinds = ((await (await guest.request.get('/api/categories')).json()) as { id: string; key: string; parentId: string | null; kind: string }[])
    // Earlier evenings have added some of their own, and each would be one more line.
    .filter((c) => !c.key.startsWith('own-') && !c.parentId && c.kind === 'FLEXIBLE')
  const many = Array.from({ length: 200 }, (_, i) => ({ ...own[0]!, id: `x${i}`, merchantName: `Shop ${i} Zürich`, categoryId: kinds[i % kinds.length]!.id, minAmount: null, maxAmount: null, mine: true }))
  await guest.route('**/api/rules', (route) => route.fulfill({ json: many }))
  await guest.goto('/learned')
  await settled(guest)
  // Folded into categories, not one long page.
  await expect(guest.getByRole('button', { name: /^Shop \d/ })).toHaveCount(0)
  expect(await guest.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(1500)
  await guest.getByRole('button', { name: /^Groceries/ }).click()
  await expect(guest.getByRole('button', { name: /^Shop \d/ }).first()).toBeVisible()
  await guest.getByRole('searchbox').fill('zurich 17')
  await expect(guest.getByRole('button', { name: /^Shop 17 / })).toBeVisible()
  await expect(guest.getByRole('button', { name: /^Shop \d/ })).toHaveCount(11)
  await guest.getByRole('searchbox').fill('leisure')
  await expect(guest.getByRole('button', { name: /^Shop \d/ }).first()).toBeVisible()
  await guest.getByRole('searchbox').fill('nothing like it')
  await expect(guest.getByText('Nothing here for “nothing like it”.')).toBeVisible()
  await guest.setViewportSize(PHONE)
  await guest.getByRole('searchbox').fill('shop')
  expect(await layout(guest)).toEqual([])
})
