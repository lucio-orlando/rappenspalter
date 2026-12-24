import type { Locator, Page } from '@playwright/test'
import type { RowDto } from '@rappen/core'
import * as de from '../src/strings/de.ts'
import * as en from '../src/strings/en.ts'
import * as es from '../src/strings/es.ts'
import * as fr from '../src/strings/fr.ts'
import * as it from '../src/strings/it.ts'
import { expect, inspect, layout, mainOption, PHONE, signIn, test } from './people.ts'

const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [PHONE, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
/** One with a whole category, because with a subcategory the picker opens on the second level. Which row comes first depends on earlier files. */
const openRow = async (page: Page) => {
  const get = async (path: string) => (await page.request.get(`/api/${path}`)).json()
  const mains = new Set(((await get('categories')) as { id: string; parentId: string | null }[]).filter((c) => !c.parentId).map((c) => c.id))
  const row = ((await get('transactions?month=2026-11&type=spending')).rows as RowDto[]).find((r) => r.type === 'normal' && r.splits.length === 1 && mains.has(r.splits[0]!.categoryId ?? ''))!
  await page.goto(`/rows?month=2026-11&q=${encodeURIComponent(row.merchantName)}`)
  await page.locator(`[data-amount="${row.amount}"]`).first().click()
  await page.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  const picker = page.getByRole('dialog', { name: 'Pick a category' })
  await expect(picker.getByRole('combobox')).toBeFocused()
  return picker
}

const headers = { 'x-rappen': '1' }
const heightOf = async (picker: Locator) => Math.round((await picker.boundingBox())!.height)

test('categories come first, and one with subcategories opens them in the same window', async ({ lea }) => {
  expect((await lea.request.post('/api/categories', { data: { name: 'Chess', parentId: null, kind: 'FLEXIBLE' }, headers })).status()).toBe(201)
  const picker = await openRow(lea)
  const search = picker.getByRole('combobox')
  // Some thirty choices, not two hundred, and each says whether it opens or picks.
  await expect(picker.getByRole('option', { name: /^[^,]+: / })).toHaveCount(0)
  expect(await picker.getByRole('option').count()).toBeLessThan(36)
  await expect(picker.getByRole('option', { name: 'Leisure, 13 subcategories', exact: true })).toBeVisible()
  await expect(picker.getByRole('option', { name: 'Chess', exact: true })).toBeVisible()
  await expect(picker.getByRole('option', { selected: true })).toHaveCount(1)
  await look(lea, 'picker')
  const height = await heightOf(picker)

  await mainOption(picker, 'Leisure').click()
  await expect(picker.getByRole('heading', { name: 'Leisure', exact: true })).toBeVisible()
  await expect(picker.getByRole('option')).toHaveCount(14)
  await expect(picker.getByRole('option').first()).toHaveText('Leisure, in general')
  await expect(picker.getByRole('option', { name: 'Leisure: Cinema', exact: true })).toHaveText('Cinema')
  await expect(picker.getByRole('listbox', { name: 'Leisure' })).toBeVisible()
  expect(await heightOf(picker)).toBe(height)
  await expect(search).toBeFocused()
  await look(lea, 'picker with subcategories')

  await picker.getByRole('button', { name: 'Back to all categories' }).click()
  await expect(mainOption(picker, 'Leisure')).toBeInViewport()
  await expect(search).toBeFocused()
  // One without subcategories is picked at once.
  await picker.getByRole('option', { name: 'Chess', exact: true }).click()
  await expect(picker).toHaveCount(0)
  await expect(lea.getByRole('dialog')).toContainText('goes to Chess.')
})

test('the picker opens where the choice is, and Escape goes back one step at a time', async ({ lea }) => {
  const picker = await openRow(lea)
  await mainOption(picker, 'Leisure').click()
  await picker.getByRole('option', { name: 'Leisure: Lottery and betting', exact: true }).click()
  const field = lea.getByRole('dialog').getByRole('button', { name: 'Category: Leisure: Lottery and betting' })
  await lea.setViewportSize(PHONE)
  await field.click()
  await expect(picker.getByRole('option', { selected: true })).toHaveText('Lottery and betting')
  await expect(picker.getByRole('option', { selected: true })).toBeInViewport({ ratio: 1 })
  await lea.keyboard.press('Escape')
  // The category says what is chosen inside it.
  await expect(picker.getByRole('option', { selected: true })).toHaveAccessibleName('Leisure: Lottery and betting, 13 subcategories')
  await expect(picker.getByRole('option', { selected: true })).toBeInViewport({ ratio: 1 })
  await lea.keyboard.press('Escape')
  await expect(picker).toHaveCount(0)
  await expect(field).toBeFocused()
  // A click beside it closes at once.
  await lea.setViewportSize({ width: 1440, height: 900 })
  await field.click()
  await expect(picker).toBeVisible()
  await lea.mouse.click(5, 5)
  await expect(picker).toHaveCount(0)
  await expect(field).toBeFocused()
  await lea.keyboard.press('Escape')
  await expect(lea.getByRole('dialog')).toHaveCount(0)
})

test('searching and picking without a mouse', async ({ lea }) => {
  const picker = await openRow(lea)
  const search = picker.getByRole('combobox')
  const field = lea.getByRole('dialog').getByRole('button', { name: /^Category:/ })
  await lea.keyboard.type('health insur')
  await expect(picker.getByRole('option')).toHaveText([/^Health insurance$/, /Basic insurance/, /Supplementary insurance/])
  await look(lea, 'picker with results')
  await lea.keyboard.press('ArrowDown')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('dialog')).toContainText('goes to Health insurance: Basic insurance.')
  // The search always looks everywhere, and finds a category itself in one go.
  await field.click()
  await expect(picker.getByRole('heading', { name: 'Health insurance', exact: true })).toBeVisible()
  await lea.keyboard.type('cine')
  await expect(picker.getByRole('option')).toHaveText(['Leisure: Cinema'])
  // Escape takes one thing back at a time: the search, the level, the window.
  await lea.keyboard.press('Escape')
  await expect(search).toHaveValue('')
  await expect(picker.getByRole('heading', { name: 'Health insurance', exact: true })).toBeVisible()
  await lea.keyboard.type('gro')
  await lea.keyboard.press('Enter')
  await expect(field).toHaveAccessibleName('Category: Groceries')

  // Enter opens a category, and Enter again takes it as a whole.
  await field.click()
  await expect(search).toBeFocused()
  await lea.keyboard.press('Enter')
  await expect(picker.getByRole('heading', { name: 'Groceries', exact: true })).toBeVisible()
  const active = picker.locator('[data-active=true]')
  await expect(active).toHaveText('Groceries, in general')
  await expect(search).toHaveAttribute('aria-activedescendant', (await active.getAttribute('id'))!)
  await lea.keyboard.press('Enter')
  await expect(picker).toHaveCount(0)
  await expect(field).toHaveAccessibleName('Category: Groceries')

  // The arrows follow what the eye sees, and left of the first column is the way back.
  await field.click()
  await expect(search).toBeFocused()
  const before = (await mainOption(picker, 'Groceries').boundingBox())!
  await lea.keyboard.press('ArrowDown')
  const below = (await active.boundingBox())!
  expect([below.y > before.y, Math.abs(below.x - before.x) < 2]).toEqual([true, true])
  await lea.keyboard.press('ArrowUp')
  await lea.keyboard.press('Enter')
  await lea.keyboard.press('ArrowDown')
  await expect(active).toHaveText('Supermarket')
  await lea.keyboard.press('ArrowRight')
  await expect(active).toHaveText('Online supermarket')
  await lea.keyboard.press('ArrowLeft')
  await expect(active).toHaveText('Supermarket')
  await lea.keyboard.press('ArrowLeft')
  await expect(active).toHaveAccessibleName('Groceries, 10 subcategories')
  await expect(search).toBeFocused()
})

test('another word for a thing leads to its subcategory', async ({ lea }) => {
  const picker = await openRow(lea)
  await lea.keyboard.type('tanken')
  await expect(picker.getByRole('option')).toHaveText(['Car and motorbike: Fuel'])
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('dialog')).toContainText('goes to Car and motorbike: Fuel.')
})

test('a category that is missing is added while sorting', async ({ lea }) => {
  const picker = await openRow(lea)
  await lea.keyboard.type('Beekeeping')
  await expect(picker.getByRole('option')).toHaveCount(0)
  await look(lea, 'picker without results')
  await picker.getByRole('button', { name: 'Add as flexible' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Beekeeping.')
})

test('inside a category, what is missing becomes a subcategory of it', async ({ lea }) => {
  const picker = await openRow(lea)
  await mainOption(picker, 'Leisure').click()
  await lea.keyboard.type('Origami')
  await expect(picker.getByRole('button', { name: /^Add as/ })).toHaveCount(0)
  await look(lea, 'picker without results in a category')
  await picker.getByRole('button', { name: 'Add to Leisure' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Leisure: Origami.')
})

test('the filter of the rows uses the same picker and adds nothing', async ({ lea }) => {
  await lea.goto('/rows')
  await lea.getByRole('button', { name: 'Category: All categories' }).click()
  const picker = lea.getByRole('dialog')
  await expect(picker.getByRole('option', { name: 'Not sorted yet' })).toBeVisible()
  await lea.keyboard.type('Skydiving')
  await expect(picker.getByRole('button', { name: /^Add/ })).toHaveCount(0)
  await picker.getByRole('combobox').fill('groc')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Groceries')
  await lea.getByRole('button', { name: 'Category: Groceries' }).click()
  await mainOption(picker, 'Travel').click()
  await expect(picker.getByRole('option').first()).toHaveText('Everything in Travel')
  await picker.getByRole('option').first().click()
  await expect(lea.getByRole('heading', { level: 1 })).toContainText('Travel')
  await lea.getByRole('button', { name: 'Category: Travel' }).click()
  await picker.getByRole('option', { name: 'All categories', exact: true }).click()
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
  await mainOption(picker, 'Groceries').tap()
  // Not in the search, and not lost either.
  await expect(picker.getByRole('option', { name: 'Everything in Groceries' })).toBeFocused()
  await picker.getByRole('button', { name: 'Back to all categories' }).tap()
  await expect(mainOption(picker, 'Groceries')).toBeFocused()
  // A double tap opens the category, and does not take what comes up under the finger.
  // Taps by place do not wait until the list listens again after the way back.
  await page.waitForTimeout(400)
  const { x, y, width, height } = (await mainOption(picker, 'Travel').boundingBox())!
  for (let i = 0; i < 2; i++) await page.touchscreen.tap(x + width / 2, y + height / 2)
  await page.waitForTimeout(400)
  await expect(picker.getByRole('option', { name: 'Everything in Travel' })).toBeVisible()
  await picker.getByRole('button', { name: 'Back to all categories' }).tap()
  await mainOption(picker, 'Groceries').tap()
  await picker.getByRole('option', { name: 'Everything in Groceries' }).tap()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Groceries')
  await context.close()
})

test('a second click or a held Enter never picks what nobody has seen', async ({ lea }) => {
  const picker = await openRow(lea)
  const heading = picker.getByRole('heading', { name: 'Leisure', exact: true })
  await mainOption(picker, 'Leisure').dblclick()
  await expect(heading).toBeVisible()
  await lea.waitForTimeout(400)
  await expect(heading).toBeVisible()
  await picker.getByRole('button', { name: 'Back to all categories' }).dblclick()
  await lea.waitForTimeout(400)
  await expect(mainOption(picker, 'Leisure')).toBeVisible()
  // Held down, Enter opens once. Pressed again, it takes the category itself.
  for (let i = 0; i < 4; i++) await lea.keyboard.down('Enter')
  await lea.keyboard.up('Enter')
  await expect(heading).toBeVisible()
  for (let i = 0; i < 4; i++) await lea.keyboard.down('Enter')
  await lea.keyboard.up('Enter')
  // Nor does it open the window again from the field below.
  await expect(picker).toHaveCount(0)
  await expect(lea.getByRole('dialog').getByRole('button', { name: 'Category: Leisure' })).toBeFocused()
})

test('the second click of a double one does not reach what was below the window', async ({ lea }) => {
  const picker = await openRow(lea)
  await lea.evaluate(() => {
    const counted = window as unknown as { second: number }
    counted.second = 0
    document.getElementById('root')!.parentElement!.addEventListener('click', (event) => (counted.second += event.detail > 1 ? 1 : 0))
  })
  await picker.getByRole('option', { name: 'Chess', exact: true }).dblclick()
  await expect(picker).toHaveCount(0)
  await expect(lea.getByRole('dialog')).toContainText('goes to Chess.')
  expect(await lea.evaluate(() => (window as unknown as { second: number }).second)).toBe(0)
})

test('there is always something marked on the level that shows, and the level is said aloud', async ({ lea }) => {
  const picker = await openRow(lea)
  const search = picker.getByRole('combobox')
  const status = picker.getByRole('status')
  const marked = async () => {
    const id = await search.getAttribute('aria-activedescendant')
    return id ? picker.locator(`[id="${id}"]`).getAttribute('aria-label', { timeout: 2000 }) : null
  }
  await lea.keyboard.type('travel')
  await expect(status).toHaveText(/^\d+ found$/)
  await lea.keyboard.press('Enter')
  await lea.getByRole('dialog').getByRole('button', { name: 'Category: Travel' }).click()
  await expect(status).toHaveText('All categories')
  const above = await search.getAttribute('aria-activedescendant')
  await mainOption(picker, 'Travel').click()
  await expect(status).toHaveText(/^Travel, \d+ subcategories$/)
  // The same category in another place is another thing for a screen reader.
  expect(await search.getAttribute('aria-activedescendant')).not.toBe(above)
  await picker.getByRole('button', { name: 'Back to all categories' }).click()
  await mainOption(picker, 'Leisure').click()
  await search.fill('x')
  await search.fill('')
  expect(await marked()).toBe('Leisure, in general')
  await picker.getByRole('option', { name: 'Leisure: Cinema', exact: true }).click()
  await lea.getByRole('dialog').getByRole('button', { name: 'Category: Leisure: Cinema' }).click()
  await search.fill('x')
  await search.fill('')
  expect(await marked()).toBe('Leisure: Cinema')
  await picker.getByRole('button', { name: 'Back to all categories' }).click()
  await search.fill('x')
  await search.fill('')
  expect(await marked()).toMatch(/^Leisure: Cinema, \d+ subcategories$/)
})

test('a hidden category is said to be hidden, and comes back with one click', async ({ lea }) => {
  const all = (await (await lea.request.get('/api/categories')).json()) as { id: string; key: string; name: string }[]
  const hide = async (key: string) => {
    const { id, name } = all.find((c) => c.key === key)!
    expect((await lea.request.put(`/api/categories/${id}`, { data: { name, hidden: true }, headers })).status()).toBeLessThan(300)
  }
  const isHidden = async (key: string) => ((await (await lea.request.get('/api/categories')).json()) as { key: string; hidden: boolean }[]).find((c) => c.key === key)!.hidden
  // One that is hidden with its category, and one of its own.
  await hide('education')
  await hide('education.exams')
  const picker = await openRow(lea)
  await lea.keyboard.type('exams')
  await expect(picker.getByText('Education: Exams is hidden.').first()).toBeVisible()
  await expect(picker.getByText(/There is no category/)).toHaveCount(0)
  await look(lea, 'picker with a hidden one')
  await picker.getByRole('button', { name: 'Show it again and take it' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Education: Exams.')
  expect([await isHidden('education'), await isHidden('education.exams')]).toEqual([false, false])

  // Said aloud too when the search has found others.
  await hide('leisure.cinema')
  await lea.request.post('/api/categories', { data: { name: 'Cinema snacks', parentId: null, kind: 'FLEXIBLE' }, headers })
  try {
    await openRow(lea)
    await lea.keyboard.type('cinema')
    await expect(picker.getByRole('option')).not.toHaveCount(0)
    await expect(picker.getByRole('status')).toHaveText(/^\d+ found\. Leisure: Cinema is hidden\.$/)
  } finally {
    const { id, name } = all.find((c) => c.key === 'leisure.cinema')!
    await lea.request.put(`/api/categories/${id}`, { data: { name, hidden: false }, headers })
  }
})

test('what is typed inside a category can become a category of its own', async ({ lea }) => {
  const picker = await openRow(lea)
  await mainOption(picker, 'Leisure').click()
  await lea.keyboard.type('Falconry')
  await expect(picker.getByRole('button', { name: 'Add to Leisure' })).toBeVisible()
  await picker.getByRole('button', { name: 'Back to all categories' }).click()
  await expect(picker.getByRole('combobox')).toHaveValue('Falconry')
  await expect(picker.getByRole('combobox')).toBeFocused()
  await picker.getByRole('button', { name: 'Add as flexible' }).click()
  await expect(lea.getByRole('dialog')).toContainText('goes to Falconry.')
})

test('sorting fits a small phone in every language, with the longest lists and names', async ({ guest }) => {
  test.setTimeout(240_000)
  await signIn(guest, 'lea')
  const idOf = Object.fromEntries(((await (await guest.request.get('/api/categories')).json()) as { id: string; key: string }[]).map((c) => [c.key, c.id]))
  const found: string[] = []
  const check = async (where: string) => {
    for (const size of [{ width: 360, height: 740 }, { width: 1440, height: 900 }]) {
      await guest.setViewportSize(size)
      found.push(...(await layout(guest)).map((problem) => `${where} at ${size.width}: ${problem}`))
    }
  }
  const longest = 'other-insurance.legal'
  const legal = ((await (await guest.request.get('/api/categories')).json()) as { key: string; name: string }[]).find((c) => c.key === longest)!
  const hide = async (hidden: boolean) => expect((await guest.request.put(`/api/categories/${idOf[longest]}`, { data: { name: legal.name, hidden }, headers })).status()).toBeLessThan(300)
  await hide(true)
  for (const [language, { t }] of Object.entries({ de, it, es, fr, en })) {
    await guest.request.put('/api/auth/language', { data: { language }, headers })
    await guest.goto('/rows?month=2026-11')
    await guest.getByRole('region').first().getByRole('button').first().click()
    await guest.getByRole('dialog').getByRole('button', { name: new RegExp(`^${t.row.category}: `) }).click()
    const picker = guest.getByRole('dialog', { name: t.picker.title })
    const back = picker.getByRole('button', { name: t.picker.back })
    for (const key of ['leisure', 'income', 'other-insurance', 'transport-pass', 'restaurants']) {
      // The row may have a subcategory from an earlier test.
      if (await back.isVisible()) await back.click()
      await picker.locator(`[role=option][data-key="${idOf[key]}"]`).click()
      await expect(back).toBeVisible()
      await check(`${language} ${key}`)
      for (const typed of ['Tierarztkostenrückerstattungsantragsgeld', 'a']) {
        await picker.getByRole('combobox').fill(typed)
        await check(`${language} ${key} with ${typed}`)
      }
      await picker.getByRole('combobox').fill('')
    }
    await back.click()
    await picker.getByRole('combobox').fill('Origami origami origami')
    await check(`${language} with nothing found`)
    // And what it says about one that is hidden.
    const { name } = ((await (await guest.request.get('/api/categories')).json()) as { key: string; name: string }[]).find((c) => c.key === longest)!
    await picker.getByRole('combobox').fill(name)
    await expect(picker.getByRole('button', { name: t.picker.showAgain })).toBeVisible()
    await check(`${language} with a hidden one`)
  }
  await guest.request.put('/api/auth/language', { data: { language: 'en' }, headers })
  await hide(false)
  expect(found).toEqual([])
})

test('the longest lists fit a small phone in every language', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'lea')
  const idOf = Object.fromEntries(((await (await guest.request.get('/api/categories')).json()) as { id: string; key: string }[]).map((c) => [c.key, c.id]))
  const found: string[] = []
  for (const [language, { t }] of Object.entries({ de, it, es, fr, en })) {
    await guest.request.put('/api/auth/language', { data: { language }, headers })
    for (const key of ['', 'leisure.lottery', 'income.family', 'other-insurance.pet', 'travel.package']) {
      await guest.goto(`/rows${key && `?category=${idOf[key]}`}`)
      await guest.getByRole('button', { name: new RegExp(`^${t.rows.category}: `) }).click()
      const picker = guest.getByRole('dialog', { name: t.picker.title })
      if (key) await expect(picker.getByRole('button', { name: t.picker.back })).toBeVisible()
      for (const size of [{ width: 360, height: 740 }, { width: 512, height: 384 }, { width: 1440, height: 900 }]) {
        await guest.setViewportSize(size)
        found.push(...(await layout(guest)).map((problem) => `${language} ${key} at ${size.width}: ${problem}`))
      }
    }
  }
  expect(found).toEqual([])
})

test('a saving is measured for a whole category, so only those are offered', async ({ lea }) => {
  await lea.goto('/savings')
  await lea.getByRole('button', { name: 'Try something of your own' }).click()
  await lea.getByRole('dialog').getByRole('button', { name: /^Which category should shrink/ }).click()
  const picker = lea.getByRole('dialog', { name: 'Pick a category' })
  // Nothing opens here: a name is all there is to a choice.
  await expect(picker.getByRole('option', { name: 'Leisure', exact: true })).toBeVisible()
  await expect(picker.getByRole('option', { name: /: |subcategor/ })).toHaveCount(0)
  await expect(picker.getByRole('option', { name: /Income|Invested/ })).toHaveCount(0)
  await picker.getByRole('option', { name: 'Leisure', exact: true }).click()
  await expect(lea.getByRole('dialog').getByRole('button', { name: 'Which category should shrink?: Leisure' })).toBeVisible()
})
