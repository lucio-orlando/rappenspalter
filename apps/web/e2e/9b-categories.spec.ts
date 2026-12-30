import type { Page } from '@playwright/test'
import { expect, headers, look, mainOption, pickCategory, test } from './people.ts'

const idOf = async (page: Page, key: string) => ((await (await page.request.get('/api/categories')).json()) as { id: string; key: string }[]).find((c) => c.key === key)!.id
const save = (page: Page, name: string | RegExp) => page.getByRole('dialog').getByRole('button', { name }).click()

const fold = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}( (\\d+ of )?\\d+ subcategor(y|ies))?( Hidden)?$`) })

test('own categories and subcategories: add, rename, hide', async ({ lea, marco, problems }) => {
  await lea.goto('/household')
  await lea.getByRole('link', { name: /^Categories/ }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Categories')
  await look(lea, 'categories')

  await lea.getByRole('button', { name: 'Add a category' }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('travel')
  await save(lea, 'Add')
  await expect(lea.getByRole('dialog').getByRole('alert')).toHaveText('There is already a category with this name here.')
  // The browser itself reports every refused request.
  expect(problems.splice(0).join()).toContain('409')
  await look(lea, 'new category')
  await lea.getByRole('dialog').getByLabel('Name').fill('Dog')
  await lea.getByText('Fixed', { exact: true }).last().click()
  await save(lea, 'Add')
  // What is new is where the eye goes next.
  await expect(lea.getByRole('region', { name: 'Fixed' }).getByRole('button', { name: 'Dog', exact: true })).toBeFocused()

  await fold(lea, 'Travel').click()
  await look(lea, 'one category')
  await lea.getByRole('button', { name: 'Add a subcategory' }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('Glamping')
  await save(lea, 'Add')
  const glamping = lea.getByRole('button', { name: 'Glamping', exact: true })
  await expect(glamping).toBeFocused()
  await expect(glamping).toBeInViewport()
  await expect(lea.getByRole('list', { name: 'Travel' }).getByRole('listitem').last()).toHaveText('Glamping')

  await fold(lea, 'Dog').click()
  await lea.getByRole('button', { name: 'Rename or hide: Dog' }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('Bello')
  await save(lea, 'Save')
  // Still open, and the focus where it was.
  await expect(lea.getByRole('button', { name: 'Rename or hide: Bello' })).toBeFocused()
  await lea.getByRole('button', { name: 'Rename or hide: Bello' }).click()
  await save(lea, 'Hide it')
  await expect(fold(lea, 'Bello')).toHaveAccessibleName('Bello Hidden')

  // The partner has the same ones, and hidden ones are not offered.
  await marco.goto('/rows')
  await marco.getByRole('region').first().getByRole('button').first().click()
  await marco.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  const picker = marco.getByRole('dialog', { name: 'Pick a category' })
  // It opens where the row is, which can be a subcategory.
  await expect(picker.getByRole('option').first()).toBeVisible()
  const back = picker.getByRole('button', { name: 'Back to all categories' })
  if (await back.isVisible()) await back.click()
  await expect(picker.getByRole('option', { name: 'Bello' })).toHaveCount(0)
  await mainOption(picker, 'Travel').click()
  await expect(picker.getByRole('option', { name: 'Travel: Glamping' })).toBeVisible()
})

test('two hundred categories are a short page, and the search opens what fits', async ({ lea }) => {
  await lea.goto('/categories')
  await expect(fold(lea, 'Groceries')).toHaveAttribute('aria-expanded', 'false')
  await expect(fold(lea, 'Groceries')).toHaveAccessibleName('Groceries 10 subcategories')
  await expect(lea.getByRole('button', { name: 'Charging', exact: true })).toHaveCount(0)
  await fold(lea, 'Groceries').click()
  await expect(lea.getByRole('list', { name: 'Groceries' }).getByRole('listitem')).toHaveCount(10)
  await fold(lea, 'Groceries').click()
  await expect(lea.getByRole('list', { name: 'Groceries' })).toHaveCount(0)

  // Another word is as good as the name.
  const search = lea.getByRole('searchbox', { name: 'Search a category' })
  await search.fill('tanken')
  await expect(fold(lea, 'Car and motorbike')).toHaveAttribute('aria-expanded', 'true')
  await expect(lea.getByRole('list', { name: 'Car and motorbike' }).getByRole('listitem')).toHaveText(['Fuel'])
  await expect(fold(lea, 'Groceries')).toHaveCount(0)
  // The number must not say nine above a list of one.
  await expect(fold(lea, 'Car and motorbike')).toHaveAccessibleName(/^Car and motorbike 1 of \d+ subcategories$/)
  await expect(lea.getByRole('main').getByRole('status')).toHaveText('1 found')
  await look(lea, 'categories found')
  // What is added shows up, also when it is not what was searched for.
  await lea.getByRole('button', { name: 'Add a subcategory' }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('Roof box')
  await save(lea, 'Add')
  await expect(lea.getByRole('button', { name: 'Roof box', exact: true })).toBeFocused()

  // The best match is on top, as in the picker, and not "Personal care".
  const first = lea.getByRole('main').getByRole('region').first().getByRole('button').first()
  await search.fill('car')
  await expect(first).toHaveAccessibleName(/^Car and motorbike/)
  await search.fill('insurance')
  await expect(first).toHaveAccessibleName('Other insurance 8 subcategories')
  await search.fill('groceries')
  await expect(lea.getByRole('list', { name: 'Groceries' }).getByRole('listitem')).toHaveCount(10)
  await search.fill('xylophone')
  await expect(lea.getByText('There is no category for “xylophone”.')).toBeVisible()
  await search.fill('')
  await expect(fold(lea, 'Groceries')).toHaveAttribute('aria-expanded', 'false')
})

test('a search leaves the page as it was, and the focus somewhere useful', async ({ lea }) => {
  expect((await lea.request.post('/api/categories', { data: { name: 'Quidditch', parentId: await idOf(lea, 'gifts') }, headers })).status()).toBe(201)
  await lea.goto('/categories')
  await fold(lea, 'Groceries').click()
  const search = lea.getByRole('searchbox', { name: 'Search a category' })
  await search.fill('quidditch')
  await expect(lea.getByRole('list', { name: 'Gifts' })).toBeVisible()
  await search.fill('')
  await expect(fold(lea, 'Groceries')).toHaveAttribute('aria-expanded', 'true')
  await expect(fold(lea, 'Gifts')).toHaveAttribute('aria-expanded', 'false')
  await search.fill('quidditch')
  await lea.getByRole('button', { name: 'Quidditch', exact: true }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('Broomball')
  await save(lea, 'Save')
  await expect(lea.getByRole('button', { name: /^(Quidditch|Broomball)$/ })).toHaveCount(0)
  await expect(search).toBeFocused()
})

test('hidden ones go to the end, and changing one leaves everything where it was', async ({ lea, problems }) => {
  await lea.goto('/categories')
  const inTransport = lea.getByRole('list', { name: /^(Transport|Getting around)$/ })
  await fold(lea, 'Transport').click()
  await lea.getByRole('button', { name: 'Rename or hide: Transport' }).click()
  await lea.getByRole('dialog').getByLabel('Name').fill('Getting around')
  await save(lea, 'Save')
  await expect(inTransport.getByRole('listitem')).toHaveCount(5)
  await lea.getByRole('button', { name: 'Add a subcategory' }).click()
  await expect(lea.getByRole('dialog')).toContainText('It counts into Getting around.')
  await lea.getByRole('dialog').getByLabel('Name').fill('Bus and tram')
  await save(lea, 'Add')
  await expect(lea.getByRole('dialog').getByRole('alert')).toHaveText('There is already a category with this name here.')
  expect(problems.splice(0).join()).toContain('409')
  await lea.keyboard.press('Escape')

  await inTransport.getByRole('button', { name: 'Train', exact: true }).click()
  // A name that says little alone comes with its category.
  await expect(lea.getByRole('dialog', { name: 'Getting around: Train' })).toBeVisible()
  await save(lea, 'Hide it')
  await expect(inTransport.getByRole('listitem').last()).toHaveText('Train Hidden')
  await expect(inTransport.getByRole('button', { name: 'Train Hidden' })).toBeFocused()
  await expect(fold(lea, 'Getting around')).toHaveAccessibleName('Getting around 4 subcategories')
  await inTransport.getByRole('button', { name: 'Train Hidden' }).click()
  await save(lea, 'Show it again')
  await expect(inTransport.getByRole('listitem').first()).toHaveText('Train')

  // A whole category goes to the end of its kind.
  await fold(lea, 'Cash').click()
  await lea.getByRole('button', { name: 'Rename or hide: Cash' }).click()
  await save(lea, 'Hide it')
  await expect(lea.getByRole('region', { name: 'Flexible' }).getByRole('button', { name: /subcategories/ }).last()).toHaveAccessibleName('Cash 2 subcategories Hidden')
  await look(lea, 'categories with hidden ones')
  await lea.getByRole('button', { name: 'Rename or hide: Cash' }).click()
  await save(lea, 'Show it again')
  await expect(fold(lea, 'Cash')).toHaveAccessibleName('Cash 2 subcategories')
  // There is only one income, so it can only get another name.
  await fold(lea, 'Income').click()
  await expect(lea.getByRole('button', { name: 'Rename: Income' })).toBeVisible()
})

test('a name as long as it can be, in one word', async ({ lea }) => {
  const name = 'Tierarztkostenrückerstattungsantragsgeld'
  expect((await lea.request.post('/api/categories', { data: { name, parentId: await idOf(lea, 'health') }, headers })).status()).toBe(201)
  await lea.goto('/categories')
  await fold(lea, 'Health').click()
  await expect(lea.getByRole('button', { name })).toBeVisible()
  await look(lea, 'a very long name')
  await lea.getByRole('button', { name }).click()
  await look(lea, 'a very long name, open')
})

test('a subcategory shows up when its category is opened', async ({ lea }) => {
  const travel = await idOf(lea, 'travel')
  await lea.goto(`/rows?category=${travel}`)
  await lea.getByRole('region').first().getByRole('button').first().click()
  await pickCategory(lea.getByRole('dialog').getByRole('button', { name: /^Category:/ }), 'Travel: Flights')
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
  await lea.request.post('/api/transactions/category', { data: { ids: [row.id], categoryId: await idOf(lea, 'invested'), scope: 'one' }, headers })
  await lea.goto('/month/2026-11')
  const line = lea.getByRole('link', { name: /invested|investments/ })
  await expect(line).toBeVisible()
  await look(lea, 'month with investments')
  await line.click()
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Invested')
})

test('Escape closes a window also after the server took its time to refuse', async ({ lea, problems }) => {
  await lea.route('**/api/categories', async (route) => {
    if (route.request().method() === 'POST') await new Promise((done) => setTimeout(done, 700))
    await route.continue().catch(() => {})
  })
  await lea.goto('/categories')
  await fold(lea, 'Groceries').click()
  await lea.getByRole('button', { name: 'Add a subcategory' }).click()
  const dialog = lea.getByRole('dialog')
  const name = dialog.getByLabel('Name')
  await name.fill('Supermarket')
  await dialog.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('There is already a category with this name here.')
  expect(problems.splice(0).join()).toContain('409')
  await lea.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})
