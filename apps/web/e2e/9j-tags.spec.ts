import type { Locator, Page } from '@playwright/test'
import { expect, inspect, layout, PHONE, settled, signIn, test } from './people.ts'

interface Tag { id: string; name: string; count: number; total: number }
interface Row { id: string; amount: number; canHide: boolean; owner: string; type: string }
const headers = { 'x-rappen': '1' }
const tags = async (page: Page) => (await (await page.request.get('/api/tags')).json()) as Tag[]
const tagged = async (page: Page, name: string) => (await tags(page)).find((tag) => tag.name === name)!
const rowsOf = async (page: Page, query: string) => ((await (await page.request.get(`/api/transactions?${query}`)).json()) as { rows: Row[]; count: number })
/** As the app writes whole francs and exact amounts, with a plain space. */
const francs = (rappen: number) => `CHF ${Math.round(rappen / 100).toLocaleString('en-US').replaceAll(',', '’')}`
const exact = (rappen: number) => `CHF ${(rappen / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }).replaceAll(',', '’')}`
const main = (page: Page) => page.getByRole('main')
const phone = async (page: Page) => {
  await page.setViewportSize(PHONE)
  expect(await layout(page)).toEqual([])
  await page.setViewportSize({ width: 1440, height: 900 })
}
async function pickDays(dialog: Locator, from: string, to: string) {
  await dialog.getByLabel('First day').fill(from)
  await dialog.getByLabel('Last day').fill(to)
  await expect(dialog.getByRole('checkbox').first()).toBeVisible()
}

test('a holiday is tagged afterwards, and has a page of its own', async ({ lea }) => {
  await lea.goto('/rows?type=spending')
  await lea.getByRole('navigation', { name: 'Spending' }).getByRole('link', { name: 'Tags' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Tags')
  await inspect(lea, 'tags')
  await phone(lea)

  await lea.getByRole('button', { name: 'New tag' }).click()
  const naming = lea.getByRole('dialog', { name: 'New tag' })
  await expect(naming).toContainText('You and Marco both see the name.')
  await naming.getByLabel('Name').fill('Italy 2026')
  await naming.getByRole('button', { name: 'Create tag' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Italy 2026')
  await expect(lea).toHaveURL(/\/tags\/[\w-]+$/)
  await inspect(lea, 'a tag with nothing in it')

  await lea.getByRole('button', { name: 'Add spending' }).click()
  const period = lea.getByRole('dialog', { name: 'Add spending' })
  await pickDays(period, '2026-07-01', '2026-07-20')
  const boxes = period.getByRole('checkbox', { checked: true })
  const ticked = await boxes.count()
  expect(ticked).toBeGreaterThan(2)
  const first = period.getByRole('checkbox').first()
  const amount = Number(await first.getAttribute('data-spent'))
  await first.uncheck()
  const sum = (await boxes.evaluateAll((all) => all.map((box) => Number(box.getAttribute('data-spent'))))).reduce((a, b) => a + b, 0)
  expect(amount).toBeGreaterThan(0)
  await expect(period.getByRole('status')).toContainText(`${ticked - 1} rows`)
  await expect(period.getByRole('status')).toContainText(exact(sum))
  await inspect(lea, 'adding spending')
  await lea.setViewportSize(PHONE)
  expect(await layout(lea)).toEqual([])
  // However long the list is, the way to finish stays in sight.
  const add = period.getByRole('button', { name: 'Add', exact: true })
  await expect(add).toBeInViewport({ ratio: 1 })
  await period.getByRole('checkbox').last().scrollIntoViewIfNeeded()
  await expect(add).toBeInViewport({ ratio: 1 })
  await lea.setViewportSize({ width: 1440, height: 900 })

  await add.click()
  await expect(lea.getByText(`${ticked - 1} rows added.`)).toBeVisible()
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect(main(lea)).toContainText('Nothing is tagged yet')
  expect((await tagged(lea, 'Italy 2026')).count).toBe(0)

  await lea.getByRole('button', { name: 'Add spending' }).click()
  await pickDays(period, '2026-07-01', '2026-07-20')
  await period.getByRole('checkbox').first().uncheck()
  await add.click()
  await expect(period).toHaveCount(0)
  await expect(main(lea)).toContainText(francs(sum))
  await expect(main(lea)).toContainText(`${ticked - 1} rows`)
  await inspect(lea, 'the page of a tag')
  await phone(lea)

  const all = await main(lea).locator('[data-amount]').count()
  const parts = lea.getByRole('list', { name: 'Where it went' })
  const category = parts.getByRole('link').first()
  const name = (await category.locator('span').first().textContent())!
  await category.click()
  await expect(lea).toHaveURL(/\/tags\/[\w-]+\?category=/)
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Italy 2026')
  await expect(lea.getByRole('heading', { level: 2, name })).toBeVisible()
  await expect.poll(() => main(lea).locator('[data-amount]').count()).toBeLessThan(all)
  await inspect(lea, 'one category of a tag')
  await lea.getByRole('link', { name: 'All of Italy 2026' }).click()
  await expect(lea).toHaveURL(/\/tags\/[\w-]+$/)
  await expect(main(lea).locator('[data-amount]')).toHaveCount(all)

  // Opened again, only what is new is offered.
  await lea.getByRole('button', { name: 'Add spending' }).click()
  await period.getByLabel('First day').fill('2026-07-01')
  await period.getByLabel('Last day').fill('2026-07-20')
  await expect(period.getByRole('checkbox', { checked: true })).toHaveCount(1)
  await period.getByLabel('Last day').fill('2026-06-01')
  await expect(period).toContainText('The last day is before the first.')
  await expect(period.getByRole('checkbox')).toHaveCount(0)

  // And the list of tags says when it was.
  await lea.keyboard.press('Escape')
  await lea.getByRole('navigation', { name: 'Spending' }).getByRole('link', { name: 'Tags' }).click()
  await expect(lea.getByRole('link', { name: /Italy 2026/ })).toContainText(/to \d+\sJuly\s2026/)
})

test('fixed costs are not ticked', async ({ lea }) => {
  const { id } = (await (await lea.request.post('/api/tags', { data: { name: 'Fixed or not' }, headers })).json()) as Tag
  await lea.goto(`/tags/${id}`)
  await lea.getByRole('button', { name: 'Add spending' }).click()
  const period = lea.getByRole('dialog', { name: 'Add spending' })
  await pickDays(period, '2026-07-01', '2026-07-01')
  await period.getByLabel('Last day').fill('2026-07-31')
  const anyway = period.getByRole('region', { name: 'Would have come anyway' }).getByRole('checkbox')
  await expect(anyway.first()).not.toBeChecked()
  await expect(anyway.and(period.getByRole('checkbox', { checked: true }))).toHaveCount(0)
  const all = await period.getByRole('checkbox').count()
  await expect(period.getByRole('checkbox', { checked: true })).toHaveCount(all - (await anyway.count()))
  await period.getByRole('button', { name: 'Tick all' }).click()
  await expect(period.getByRole('checkbox', { checked: true })).toHaveCount(all)
  await period.getByRole('button', { name: 'Tick none' }).click()
  await expect(period.getByRole('checkbox', { checked: true })).toHaveCount(0)
  await expect(period.getByRole('button', { name: 'Add', exact: true })).toBeDisabled()
  await period.getByLabel('First day').fill('2030-01-01')
  await period.getByLabel('Last day').fill('2030-01-02')
  await expect(period).toContainText('No spending on these days')
  await lea.request.delete(`/api/tags/${id}`, { headers })
})

test('a tag is added and removed in the window of a row', async ({ lea }) => {
  await lea.goto('/rows?type=spending&month=2026-08')
  const row = main(lea).locator('li button').first()
  await row.click()
  const window_ = lea.getByRole('dialog').first()
  await window_.getByRole('button', { name: 'Add a tag' }).click()
  const picker = lea.getByRole('dialog', { name: 'Add a tag' })
  await expect(picker).toContainText('You and Marco both see the name.')
  await picker.getByRole('searchbox').fill('Birthday')
  await inspect(lea, 'picking a tag')
  await picker.getByRole('button', { name: 'Add “Birthday”' }).click()
  await expect(lea.getByText('Added to Birthday.')).toBeVisible()
  await expect(lea.getByRole('dialog')).toHaveCount(0)
  await expect(row).toContainText('Birthday')
  expect((await tagged(lea, 'Birthday')).count).toBe(1)

  // The filter is in the address, and works for the file too.
  await lea.getByRole('button', { name: 'More filters' }).click()
  await lea.getByLabel('Tag', { exact: true }).selectOption('Birthday')
  await expect(lea).toHaveURL(/tag=/)
  await expect(main(lea).locator('li button')).toHaveCount(1)
  await expect(lea.getByRole('link', { name: 'Save as CSV' })).toHaveAttribute('href', /tag=/)
  await lea.getByRole('button', { name: 'Fewer filters' }).click()
  await expect(lea.getByRole('button', { name: 'Remove filter: tag Birthday' })).toBeVisible()
  await lea.reload()
  await expect(main(lea).locator('li button')).toHaveCount(1)

  await row.click()
  await inspect(lea, 'a tagged row')
  await lea.setViewportSize(PHONE)
  expect(await layout(lea)).toEqual([])
  await lea.setViewportSize({ width: 1440, height: 900 })
  await window_.getByRole('button', { name: 'Remove tag Birthday' }).click()
  await expect(lea.getByText('Removed from Birthday.')).toBeVisible()
  await expect(main(lea)).toContainText('No rows match')
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect(main(lea).locator('li button')).toHaveCount(1)
  // An existing tag is offered, not made a second time.
  await lea.goto('/rows?type=spending&month=2026-09')
  await row.click()
  await window_.getByRole('button', { name: 'Add a tag' }).click()
  await picker.getByRole('searchbox').fill('birthday')
  await expect(picker.getByRole('button', { name: /^Add “/ })).toHaveCount(0)
  await picker.getByRole('button', { name: 'Birthday', exact: true }).click()
  await expect.poll(async () => (await tagged(lea, 'Birthday')).count).toBe(2)
})

test('money that is no spending cannot be tagged', async ({ lea }) => {
  await lea.goto('/rows?type=income')
  await main(lea).locator('li button').first().click()
  await expect(lea.getByRole('dialog')).toContainText('From the bank')
  await expect(lea.getByRole('dialog').getByRole('button', { name: 'Add a tag' })).toHaveCount(0)
})

test('Marco sees the same tag, without what Lea hid', async ({ lea, marco }) => {
  const italy = await tagged(lea, 'Italy 2026')
  const before = await tagged(marco, 'Italy 2026')
  const secret = (await rowsOf(lea, `tag=${italy.id}&type=spending`)).rows.find((row) => row.canHide && row.owner === 'me' && row.amount < 0)!
  const hide = (visibility: string) => lea.request.post('/api/transactions/visibility', { data: { ids: [secret.id], visibility }, headers })
  expect((await hide('HIDDEN')).ok()).toBe(true)
  try {
    const after = await tagged(marco, 'Italy 2026')
    expect(after.total).toBe(before.total + secret.amount)
    await marco.goto(`/tags/${italy.id}`)
    await expect(main(marco)).toContainText(francs(after.total))
    await expect(main(marco)).toContainText(`${after.count} rows`)
    await expect(main(marco)).not.toContainText(/hidden|private/i)
    await lea.goto(`/tags/${italy.id}`)
    await expect(main(lea)).toContainText(francs(italy.total))
  } finally {
    await hide('SHARED')
  }
})

test('renaming and deleting', async ({ lea, problems }) => {
  const italy = await tagged(lea, 'Italy 2026')
  const all = (await rowsOf(lea, 'type=spending')).count
  await lea.goto(`/tags/${italy.id}`)
  await lea.getByRole('button', { name: 'Rename' }).click()
  const naming = lea.getByRole('dialog', { name: 'Rename' })
  await naming.getByLabel('Name').fill('weekend in the mountains')
  await naming.getByRole('button', { name: 'Save' }).click()
  await expect(naming.getByRole('alert')).toHaveText('There is already a tag with this name.')
  // The browser says that the server refused. That is the one thing it may say.
  expect(problems.splice(0).join()).toContain('409')
  await naming.getByLabel('Name').fill('Italy by train')
  await naming.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Italy by train')
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Italy 2026')
  await lea.getByRole('button', { name: 'Rename' }).click()
  await naming.getByLabel('Name').fill('Italy by train')
  await naming.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Italy by train')

  await lea.getByRole('button', { name: 'Delete' }).click()
  const asking = lea.getByRole('dialog', { name: 'Delete Italy by train?' })
  await expect(asking).toContainText('The rows stay')
  await inspect(lea, 'deleting a tag')
  await asking.getByRole('button', { name: 'Delete' }).click()
  await expect(lea).toHaveURL(/\/tags$/)
  await expect(lea.getByText('Italy by train is deleted.')).toBeVisible()
  await expect(lea.getByRole('link', { name: /Italy by train/ })).toHaveCount(0)
  expect((await rowsOf(lea, 'type=spending')).count).toBe(all)

  await lea.goto(`/tags/${italy.id}`)
  await expect(main(lea)).toContainText('This is no longer here')
})

test('two hundred tags stay easy to look through', async ({ guest }) => {
  await signIn(guest, 'lea')
  const many = Array.from({ length: 200 }, (_, i) => ({ id: `x${i}`, name: `Trip ${i} Zürich`, count: 3, total: 12_300, firstDate: '2026-07-02', lastDate: '2026-08-03' }))
  await guest.route('**/api/tags', (route) => route.fulfill({ json: many }))
  await guest.goto('/tags')
  await settled(guest)
  const links = main(guest).getByRole('link', { name: /^Trip \d/ })
  await expect(links).toHaveCount(20)
  await guest.getByRole('searchbox').fill('zurich 17')
  await expect(links).toHaveCount(11)
  await guest.getByRole('searchbox').fill('nothing like it')
  await expect(guest.getByText('No tag called “nothing like it”.')).toBeVisible()
  await guest.getByRole('searchbox').fill('')
  await guest.getByRole('button', { name: 'Show all 200' }).click()
  await expect(links).toHaveCount(200)
  await guest.setViewportSize(PHONE)
  expect(await layout(guest)).toEqual([])

  await guest.goto('/rows?type=spending&month=2026-08')
  await main(guest).locator('li button').first().click()
  await guest.getByRole('button', { name: 'Add a tag' }).click()
  const picker = guest.getByRole('dialog', { name: 'Add a tag' })
  await expect(picker.getByRole('listitem')).toHaveCount(8)
  await picker.getByRole('searchbox').fill('trip 150')
  await expect(picker.getByRole('listitem')).toHaveCount(1)
  expect(await layout(guest)).toEqual([])
})

/** A row of Marco's that Lea sees, so that he can take it away from them. */
const marcosRow = async (marco: Page, from: string, to: string) =>
  (await rowsOf(marco, `type=spending&from=${from}&to=${to}`)).rows.find((row) => row.canHide && row.owner === 'me' && row.amount < 0)!
const show = (marco: Page, id: string, visibility: string) => marco.request.post('/api/transactions/visibility', { data: { ids: [id], visibility }, headers })

test('a row that is hidden while the window is open leaves the list, and the rest can be added', async ({ lea, marco, problems }) => {
  const { id } = (await (await lea.request.post('/api/tags', { data: { name: 'Meanwhile' }, headers })).json()) as Tag
  const theirs = await marcosRow(marco, '2026-08-01', '2026-08-31')
  await lea.goto(`/tags/${id}`)
  await lea.getByRole('button', { name: 'Add spending' }).click()
  const period = lea.getByRole('dialog', { name: 'Add spending' })
  await pickDays(period, '2026-08-01', '2026-08-31')
  await period.getByRole('button', { name: 'Tick all' }).click()
  const all = await period.getByRole('checkbox').count()
  await show(marco, theirs.id, 'HIDDEN')
  try {
    const add = period.getByRole('button', { name: 'Add', exact: true })
    await add.click()
    await expect(lea.getByText('This is no longer here.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('404')
    await expect(period.getByRole('checkbox')).toHaveCount(all - 1)
    await add.click()
    await expect(lea.getByText(`${all - 1} rows added.`)).toBeVisible()
  } finally {
    await show(marco, theirs.id, 'SHARED')
    await lea.request.delete(`/api/tags/${id}`, { headers })
  }
})

test('a tag that is deleted while its window is open is gone from the screen', async ({ lea, marco, problems }) => {
  const { id } = (await (await lea.request.post('/api/tags', { data: { name: 'Short lived' }, headers })).json()) as Tag
  await lea.goto(`/tags/${id}`)
  await lea.getByRole('button', { name: 'Add spending' }).click()
  const period = lea.getByRole('dialog', { name: 'Add spending' })
  await pickDays(period, '2026-08-01', '2026-08-31')
  await marco.request.delete(`/api/tags/${id}`, { headers })
  await period.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(main(lea)).toContainText('This is no longer here')
  await expect(lea.getByRole('dialog')).toHaveCount(0)
  expect(problems.splice(0).join()).toContain('404')

  // The filter of a deleted tag, kept in an address, says what it is.
  await lea.goto(`/rows?type=spending&tag=${id}`)
  await expect(lea.getByRole('button', { name: 'Remove filter: Deleted tag' })).toBeVisible()
  await lea.getByRole('button', { name: 'More filters' }).click()
  await expect(lea.getByLabel('Tag', { exact: true }).locator('option:checked')).toHaveText('Deleted tag')
})

test('a tag name that the partner took a moment ago is said to be a tag, and is then offered', async ({ lea, marco, problems }) => {
  await lea.goto('/rows?type=spending&month=2026-08')
  await main(lea).locator('li button').first().click()
  await lea.getByRole('dialog').getByRole('button', { name: 'Add a tag' }).click()
  const picker = lea.getByRole('dialog', { name: 'Add a tag' })
  await picker.getByRole('searchbox').fill('Same idea')
  const { id } = (await (await marco.request.post('/api/tags', { data: { name: 'Same idea' }, headers })).json()) as Tag
  await picker.getByRole('button', { name: 'Add “Same idea”' }).click()
  await expect(lea.getByText('There is already a tag with this name.')).toBeVisible()
  expect(problems.splice(0).join()).toContain('409')
  await picker.getByRole('button', { name: 'Same idea', exact: true }).click()
  await expect(lea.getByText('Added to Same idea.')).toBeVisible()
  await lea.request.delete(`/api/tags/${id}`, { headers })
})

test('Enter takes the first tag shown, and makes one only when none fits', async ({ lea }) => {
  const made = async (name: string) => ((await (await lea.request.post('/api/tags', { data: { name }, headers })).json()) as Tag).id
  const id = await made('Sailing week')
  await lea.goto('/rows?type=spending&month=2026-08')
  const open = async () => {
    await main(lea).locator('li button').first().click()
    await lea.getByRole('dialog').getByRole('button', { name: 'Add a tag' }).click()
  }
  const box = lea.getByRole('dialog', { name: 'Add a tag' }).getByRole('searchbox')
  await open()
  await box.fill('sail')
  await box.press('Enter')
  await expect(lea.getByText('Added to Sailing week.')).toBeVisible()
  expect((await tags(lea)).map((tag) => tag.name)).not.toContain('sail')
  await open()
  await box.fill('Rowing')
  await box.press('Enter')
  await expect(lea.getByText('Added to Rowing.')).toBeVisible()
  for (const gone of [id, (await tagged(lea, 'Rowing')).id]) await lea.request.delete(`/api/tags/${gone}`, { headers })
})

test('Undo takes a tag that was made for the row away again, but not one that something else has got', async ({ lea }) => {
  await lea.goto('/rows?type=spending&month=2026-08')
  const make = async (name: string) => {
    await main(lea).locator('li button').first().click()
    await lea.getByRole('dialog').getByRole('button', { name: 'Add a tag' }).click()
    await lea.getByRole('dialog', { name: 'Add a tag' }).getByRole('searchbox').fill(name)
    await lea.getByRole('button', { name: `Add “${name}”` }).click()
    await expect(lea.getByText(`Added to ${name}.`)).toBeVisible()
  }
  await make('By mistake')
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => tagged(lea, 'By mistake')).toBeUndefined()
  await make('Useful')
  const { id } = await tagged(lea, 'Useful')
  try {
    const other = (await rowsOf(lea, 'type=spending&month=2026-09')).rows[0]!
    expect((await lea.request.post(`/api/tags/${id}/rows`, { data: { add: [other.id], remove: [] }, headers })).ok()).toBe(true)
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(async () => (await tagged(lea, 'Useful')).count).toBe(1)
  } finally {
    await lea.request.delete(`/api/tags/${id}`, { headers })
  }
})

test('a row that turns up while the window is open is ticked like the others', async ({ lea, marco, problems }) => {
  const { id } = (await (await lea.request.post('/api/tags', { data: { name: 'Turned up' }, headers })).json()) as Tag
  const [late, gone] = (await rowsOf(marco, 'type=spending&from=2026-08-01&to=2026-08-31')).rows.filter((row) => row.canHide && row.owner === 'me' && row.amount < 0)
  await show(marco, late!.id, 'HIDDEN')
  try {
    await lea.goto(`/tags/${id}`)
    await lea.getByRole('button', { name: 'Add spending' }).click()
    const period = lea.getByRole('dialog', { name: 'Add spending' })
    await pickDays(period, '2026-08-01', '2026-08-31')
    await period.getByRole('button', { name: 'Tick all' }).click()
    const all = await period.getByRole('checkbox').count()
    await show(marco, late!.id, 'SHARED')
    await show(marco, gone!.id, 'HIDDEN')
    await period.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(lea.getByText('This is no longer here.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('404')
    await expect(period.getByRole('status')).toContainText(`${all} rows`)
    await expect(period.getByRole('checkbox', { checked: true })).toHaveCount(all)
  } finally {
    for (const row of [late!, gone!]) await show(marco, row.id, 'SHARED')
    await lea.request.delete(`/api/tags/${id}`, { headers })
  }
})

test('a row that the partner hid a moment ago leaves the list when its change is refused', async ({ lea, marco, problems }) => {
  const theirs = (await rowsOf(marco, 'type=spending&month=2026-08')).rows.find((row) => row.canHide && row.owner === 'me' && row.type === 'normal')!
  await lea.goto('/rows?type=spending&month=2026-08')
  const row = main(lea).locator(`[data-amount="${theirs.amount}"]`)
  await expect(row.first()).toBeVisible()
  const before = await row.count()
  await row.first().click()
  await show(marco, theirs.id, 'HIDDEN')
  try {
    await lea.getByRole('dialog').getByRole('button', { name: 'This is a transfer' }).click()
    await expect(lea.getByText('This is no longer here.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('404')
    await expect(row).toHaveCount(before - 1)
  } finally {
    await show(marco, theirs.id, 'SHARED')
  }
})
