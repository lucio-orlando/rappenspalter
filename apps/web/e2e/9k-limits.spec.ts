import type { Page } from '@playwright/test'
import { expect, inspect, layout, PHONE, sample, settled, test } from './people.ts'

const headers = { 'x-rappen': '1' }
interface Category { id: string; key: string; name: string; limit: number | null }
const categories = async (page: Page) => (await (await page.request.get('/api/categories')).json()) as Category[]
const category = async (page: Page, key: string) => (await categories(page)).find((c) => c.key === key)!
const spentOn = async (page: Page, month: string, id: string) =>
  ((await (await page.request.get(`/api/overview/${month}`)).json()) as { breakdown: { categoryId: string; amount: number }[] }).breakdown.find((b) => b.categoryId === id)?.amount ?? 0
const put = (page: Page, id: string, amount: number | null) => page.request.put(`/api/categories/${id}/limit`, { data: { amount }, headers })
/** As the app writes whole francs, with a plain space. */
const francs = (rappen: number) => `CHF ${Math.round(rappen / 100).toLocaleString('en-US').replaceAll(',', '’')}`
const lines = (page: Page) => page.getByRole('list', { name: 'Limits' })
const open = async (page: Page) => {
  await page.getByRole('main').getByRole('button', { name: /^(Set limits|Limits)$/ }).click()
  return page.getByRole('dialog', { name: 'Limits' })
}
const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.setViewportSize(PHONE)
    await inspect(page, where)
    await page.setViewportSize({ width: 1440, height: 900 })
    await inspect(page, where)
  }
}

test('a limit is set and shows when it is tight', async ({ lea, marco }) => {
  const shopping = await category(lea, 'shopping')
  const spent = await spentOn(lea, '2026-11', shopping.id)
  await lea.goto('/month/2026-11')
  const dialog = await open(lea)
  await expect(dialog).toContainText('Private spending is not counted.')
  // Those with a limit come first, then the rest. Fixed costs have none.
  await expect(dialog.getByLabel('Housing')).toHaveCount(0)
  expect(await dialog.getByRole('textbox').first().inputValue()).not.toBe('')
  await expect(dialog.getByLabel('Shopping')).toHaveAccessibleDescription(/^Usually CHF\s[\d’]+$/)
  await look(lea, 'setting limits')

  await dialog.getByLabel('Shopping').fill('100')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(lea.getByText('Limits saved.')).toBeVisible()
  const line = lines(lea).getByRole('link', { name: `Shopping: ${francs(spent - 10_000)} over the limit` })
  await expect(line).toBeVisible()
  // The same for both.
  await marco.goto('/month/2026-11')
  await expect(lines(marco)).toContainText('Shopping')
  await look(lea, 'a month over a limit')

  // Undo puts the old amounts back, also when there was none.
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect(line).toHaveCount(0)
  expect((await category(lea, 'shopping')).limit).toBeNull()

  // The month that runs has purchases of Lea's only with this file. The demo has an older one of the same name, and an earlier spec may have left Marco's rows in it.
  const file = 'lea-visa.csv'
  const imports = async () => ((await (await lea.request.get('/api/imports')).json()) as { id: string; fileName: string; lastDate: string | null; undone: boolean }[])
    .filter((x) => x.fileName === file && !x.undone && (x.lastDate ?? '') >= '2026-12')
  const imported = (await imports()).length === 0
  try {
    await put(lea, shopping.id, 10_000)
    await lea.reload()
    await line.click()
    await expect(lea).toHaveURL(new RegExp(`/rows\\?.*month=2026-11.*category=${shopping.id}|/rows\\?.*category=${shopping.id}.*month=2026-11`))

    // While the month runs, it says how close it is.
    if (imported) {
      await lea.goto('/import')
      await lea.getByTestId('files').setInputFiles(sample(file))
      await lea.getByRole('button', { name: /^Import \d+ transactions?$/ }).click()
      await expect(lea.getByText(/rows? imported\./)).toBeVisible()
    }
    const running = await spentOn(lea, '2026-12', shopping.id)
    expect(running).toBeGreaterThan(0)
    const limit = Math.ceil(running / 90) * 100
    await put(lea, shopping.id, limit)
    await lea.goto('/month/2026-12')
    await expect(lines(lea).getByRole('link', { name: `Shopping: ${francs(running)} of ${francs(limit)}` })).toBeVisible()
    await look(lea, 'a running month close to a limit')
  } finally {
    await put(lea, shopping.id, null)
    if (imported) for (const { id } of await imports()) await lea.request.delete(`/api/imports/${id}`, { headers })
  }
})

test('nothing is shown while there is room', async ({ lea }) => {
  const before = (await categories(lea)).filter((c) => c.limit !== null)
  await lea.goto('/month/2026-11')
  // Of the limits in the demo, only the one that is over says something.
  await expect(lines(lea).getByRole('listitem')).toHaveCount(1)
  await expect(lines(lea)).toContainText('Leisure')

  let dialog = await open(lea)
  await dialog.getByLabel('Leisure').fill('5000')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(lines(lea)).toHaveCount(0)
  await expect(lea.getByRole('main').getByRole('button', { name: 'Limits' })).toBeVisible()

  // Clearing a field takes the limit away. With none left, the button says what it is for.
  dialog = await open(lea)
  for (const field of await dialog.getByRole('textbox').all()) await field.fill('')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByRole('main').getByRole('button', { name: 'Set limits' })).toBeVisible()
  expect((await categories(lea)).filter((c) => c.limit !== null)).toEqual([])
  for (const c of before) await put(lea, c.id, c.limit)
})

test('an amount that is no number cannot be saved', async ({ lea }) => {
  await lea.goto('/month/2026-11')
  const dialog = await open(lea)
  const field = dialog.getByLabel('Travel')
  const save = dialog.getByRole('button', { name: 'Save' })
  for (const wrong of ['about 200', '-5', '0', '30000000']) {
    await field.fill(wrong)
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await expect(dialog.getByText('Enter an amount, or leave it empty.')).toBeVisible()
    await expect(save).toBeDisabled()
  }
  await field.press('Enter')
  await expect(dialog).toBeVisible()
  await lea.setViewportSize(PHONE)
  expect(await layout(lea)).toEqual([])
  await field.fill('200')
  await expect(save).toBeEnabled()
  await field.fill('')
  await expect(save).toBeEnabled()
  expect((await category(lea, 'travel')).limit).toBeNull()
})

test('what was saved stays when a later one fails, and trying again finishes', async ({ lea, problems }) => {
  // Earlier tests rename categories, so the fields are found by what they are called now.
  // Nothing is usually spent on travel, so it is listed, and saved, after transport.
  const [transport, travel] = [await category(lea, 'transport'), await category(lea, 'travel')]
  await lea.goto('/month/2026-11')
  const dialog = await open(lea)
  await dialog.getByLabel(transport.name, { exact: true }).fill('300')
  await dialog.getByLabel(travel.name, { exact: true }).fill('200')
  await lea.route(`**/api/categories/${travel.id}/limit`, (route) => route.fulfill({ status: 500, json: { code: 'unexpected' } }))
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByText('Something broke on our side.')).toBeVisible()
  // The browser itself reports every refused request.
  expect(problems.splice(0).join()).toContain('500')
  await expect(dialog.getByLabel(travel.name, { exact: true })).toHaveValue('200')
  expect((await category(lea, 'transport')).limit).toBe(30_000)
  expect((await category(lea, 'travel')).limit).toBeNull()

  await lea.unroute(`**/api/categories/${travel.id}/limit`)
  // Thinking again about the one that was saved: an empty field must take it away.
  await dialog.getByLabel(transport.name, { exact: true }).fill('')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  expect((await category(lea, 'travel')).limit).toBe(20_000)
  expect((await category(lea, 'transport')).limit).toBeNull()
  // Undo goes back to what was there when the window opened, for both.
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(async () => [(await category(lea, 'transport')).limit, (await category(lea, 'travel')).limit]).toEqual([null, null])
})

test('Undo leaves alone what this window never sent', async ({ lea, marco, problems }) => {
  const [transport, travel] = [await category(lea, 'transport'), await category(lea, 'travel')]
  await lea.goto('/month/2026-11')
  const dialog = await open(lea)
  await dialog.getByLabel(transport.name, { exact: true }).fill('300')
  await dialog.getByLabel(travel.name, { exact: true }).fill('200')
  await lea.route(`**/api/categories/${transport.id}/limit`, (route) => route.fulfill({ status: 500, json: { code: 'unexpected' } }))
  try {
    // Marco has the same idea for one of them, before anything of Lea's has arrived.
    await put(marco, travel.id, 20_000)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(lea.getByText('Something broke on our side.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('500')
    await lea.unroute(`**/api/categories/${transport.id}/limit`)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(async () => (await category(lea, 'transport')).limit).toBeNull()
    await settled(lea)
    expect((await category(lea, 'travel')).limit).toBe(20_000)
  } finally {
    for (const c of [transport, travel]) await put(lea, c.id, c.limit)
  }
})

test('the month behind the window shows what was saved before one failed', async ({ lea, problems }) => {
  const [shopping, travel] = [await category(lea, 'shopping'), await category(lea, 'travel')]
  await lea.goto('/month/2026-11')
  const dialog = await open(lea)
  await dialog.getByLabel(shopping.name, { exact: true }).fill('100')
  await dialog.getByLabel(travel.name, { exact: true }).fill('200')
  await lea.route(`**/api/categories/${travel.id}/limit`, (route) => route.fulfill({ status: 500, json: { code: 'unexpected' } }))
  try {
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(lea.getByText('Something broke on our side.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('500')
    await lea.keyboard.press('Escape')
    await expect(lines(lea)).toContainText(shopping.name)
  } finally {
    await put(lea, shopping.id, shopping.limit)
  }
})
