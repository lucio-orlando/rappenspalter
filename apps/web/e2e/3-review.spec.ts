import type { Locator, Page } from '@playwright/test'
import type { ReviewDto } from '@rappen/core'
import { expect, inspect, mainOption, PHONE, pickCategory, settled, test } from './people.ts'

test('a hidden row is gone for the partner and comes back when shared', async ({ lea, marco }) => {
  await lea.goto('/rows?q=Kitag')
  await lea.getByRole('button', { name: /^Kitag/ }).first().click()
  await expect(lea.getByRole('dialog')).toBeVisible()
  await inspect(lea, 'row dialog')
  const before = await countRows(marco, 'Kitag')
  await lea.getByText('Hidden', { exact: true }).click()
  await expect(lea.getByText('Hidden from Marco.')).toBeVisible()
  expect(await countRows(marco, 'Kitag')).toBe(before - 1)
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => countRows(marco, 'Kitag')).toBe(before)
})
async function countRows(page: import('@playwright/test').Page, q: string) {
  await page.goto(`/rows?q=${q}`)
  await settled(page)
  return page.getByRole('button', { name: new RegExp(`^${q}`) }).count()
}

test('correcting a row asks how far it should go', async ({ lea }) => {
  await lea.goto('/rows?q=Starbucks')
  await lea.getByRole('button', { name: /^Starbucks/ }).first().click()
  await pickCategory(lea.getByRole('dialog').getByRole('button', { name: /^Category:/ }), 'Leisure')
  await expect(lea.getByText(/\d+ earlier rows will change too/)).toBeVisible()
  await lea.getByRole('button', { name: 'Only this one' }).click()
  await expect(lea.getByText('Moved to Leisure.')).toBeVisible()
  await lea.getByRole('button', { name: 'Undo' }).click()
  await settled(lea)
  await expect(lea.getByRole('button', { name: /^Starbucks/ }).first()).toContainText('Restaurants')
})

test('a split always adds up', async ({ lea }) => {
  await lea.goto('/review')
  await settled(lea)
  const name = (await lea.getByRole('heading', { level: 2 }).textContent())!
  await lea.keyboard.press('s')
  const dialog = lea.getByRole('dialog')
  await expect(dialog).toContainText(`Split ${name}`)
  await inspect(lea, 'split dialog')
  const total = Number((await dialog.locator('output').textContent())!)
  await dialog.getByLabel('Part 2').fill('1.25')
  await expect(dialog.locator('output')).toHaveText((total - 1.25).toFixed(2))
  await dialog.getByLabel('Part 2').fill('99999')
  await expect(dialog.getByRole('alert')).toContainText('too much')
  await dialog.getByLabel('Part 2').fill('1.25')
  await pickCategory(dialog.getByRole('button', { name: /^Category:/ }).first(), 'Groceries')
  await pickCategory(dialog.getByRole('button', { name: /^Category:/ }).last(), 'Gifts')
  await dialog.getByRole('button', { name: 'Save split' }).click()
  await expect(dialog).toBeHidden()
  await lea.keyboard.press('u')
  await expect(lea.getByRole('heading', { level: 2 })).toHaveText(name)
})

test('review offers every category, and then its subcategories, but asks for neither', async ({ lea }) => {
  await lea.goto('/review')
  await settled(lea)
  const heading = lea.getByRole('heading', { level: 2 })
  const name = (await heading.textContent())!
  await lea.keyboard.press('c')
  await expect(lea.getByRole('combobox')).toBeFocused()
  await lea.keyboard.type('trav')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('radio', { name: 'Travel' })).toBeChecked()
  // Folded, but it says that there is more.
  const parts = lea.getByRole('group', { name: 'More exactly, if you like' })
  const more = lea.getByRole('button', { name: 'More exactly' })
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(parts).toHaveCount(0)
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await inspect(lea, 'review with subcategories')
  await parts.getByRole('button', { name: 'Camping' }).click()
  await expect(lea.getByRole('radio', { name: 'Travel: Camping' })).toBeChecked()
  await expect(lea.getByRole('button', { name: 'Accept Travel: Camping' })).toBeFocused()
  await parts.getByRole('button', { name: 'Camping' }).click()
  await expect(lea.getByRole('button', { name: 'Accept Travel', exact: true })).toBeVisible()
  // Picked with the mouse, Enter accepts and does not open the list again.
  await lea.getByRole('button', { name: 'All categories' }).click()
  await mainOption(lea.getByRole('dialog'), 'Travel').click()
  await lea.getByRole('dialog').getByRole('option', { name: 'Travel: Camping' }).click()
  await expect(lea.getByRole('button', { name: 'Accept Travel: Camping' })).toBeFocused()
  await lea.keyboard.press('Enter')
  await expect(heading).not.toHaveText(name)
  await lea.getByRole('button', { name: 'Undo' }).first().click()
  await expect(heading).toHaveText(name)
})

/** The first question comes with this proposal. */
async function propose(page: Page, key: string, second?: string) {
  const id = ((await (await page.request.get('/api/categories')).json()) as { id: string; key: string }[]).find((c) => c.key === key)!.id
  await page.route('**/api/review', async (route) => {
    const response = await route.fetch()
    const review = (await response.json()) as ReviewDto
    const first = review.groups[0]!
    await route.fulfill({ response, json: { ...review, groups: [{ ...first, confident: true, likely: [id, ...(second ? [second] : []), ...first.likely.filter((other) => other !== id)].slice(0, 6) }, ...review.groups.slice(1)] } })
  })
  await page.goto('/review')
  await settled(page)
  return id
}

test('a proposed subcategory is accepted with one click', async ({ lea }) => {
  const id = await propose(lea, 'groceries.bakery')
  const heading = lea.getByRole('heading', { level: 2 })
  const name = (await heading.textContent())!
  await expect(lea.getByRole('radio', { name: 'Groceries: Bakery' })).toBeChecked()
  await expect(lea.getByRole('button', { name: 'More exactly' })).toHaveAttribute('aria-expanded', 'false')
  await inspect(lea, 'review with a proposed subcategory')
  // The numbers and the arrows still go through the choices.
  await lea.keyboard.press('2')
  await expect(lea.getByRole('radio').nth(1)).toBeChecked()
  await lea.keyboard.press('ArrowUp')
  await expect(lea.getByRole('radio').first()).toBeChecked()
  const sent = lea.waitForRequest('**/api/transactions/category')
  await lea.getByRole('button', { name: 'Accept Groceries: Bakery' }).click()
  expect((await sent).postDataJSON()).toMatchObject({ categoryId: id })
  await expect(heading).not.toHaveText(name)
  await lea.getByRole('button', { name: 'Undo' }).first().click()
  await expect(heading).toHaveText(name)
})

test('a marked choice keeps its subcategory, and the focus is never lost with the subcategories', async ({ lea }) => {
  const made = await lea.request.post('/api/categories', { data: { name: 'Curling', parentId: null, kind: 'FLEXIBLE' }, headers: { 'x-rappen': '1' } })
  const curling = ((await made.json()) as { id: string }).id
  await propose(lea, 'leisure', curling)
  const more = lea.getByRole('button', { name: 'More exactly' })
  const parts = lea.getByRole('group', { name: 'More exactly, if you like' })
  await more.click()
  await parts.getByRole('button', { name: 'Cinema' }).click()
  const accept = lea.getByRole('button', { name: 'Accept Leisure: Cinema' })
  await lea.getByRole('radio', { name: 'Leisure: Cinema' }).click()
  await expect(accept).toBeVisible()
  await lea.keyboard.press('1')
  await expect(accept).toBeVisible()
  // Curling has no subcategories, so the button goes away while it has the focus.
  await more.focus()
  await lea.keyboard.press('2')
  await expect(more).toHaveCount(0)
  await expect(lea.getByRole('button', { name: 'Accept Curling' })).toBeFocused()
  await lea.keyboard.press('1')
  await parts.getByRole('button', { name: 'Cinema' }).focus()
  await lea.keyboard.press('2')
  await expect(lea.getByRole('button', { name: 'Accept Curling' })).toBeFocused()
})

for (const [width, height] of [[390, 844], [360, 740]] as const) {
  test(`on a phone the subcategories stay clear of the bar at the bottom, folded and open, at ${width}`, async ({ lea }) => {
    await lea.setViewportSize({ width, height })
    // Thirteen, the longest list there is.
    await propose(lea, 'leisure')
    const heading = lea.getByRole('heading', { level: 2 })
    const name = (await heading.textContent())!
    const more = lea.getByRole('button', { name: 'More exactly' })
    const accept = lea.getByRole('button', { name: /^Accept Leisure/ })
    const clear = async (what: Locator) => {
      const [box, bar] = [(await what.boundingBox())!, (await accept.boundingBox())!]
      return [box.y >= 0, box.y + box.height <= bar.y - 12]
    }
    expect(await clear(more)).toEqual([true, true])
    await inspect(lea, 'review on a phone, folded')
    await more.click()
    const parts = lea.getByRole('group', { name: 'More exactly, if you like' })
    await expect(parts.getByRole('button')).toHaveCount(13)
    await expect.poll(() => clear(parts)).toEqual([true, true])
    await inspect(lea, 'review on a phone, open')
    // The next question starts at its name, not where this one was scrolled to.
    await parts.getByRole('button', { name: 'Lottery and betting' }).click()
    await lea.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await accept.click()
    await expect(heading).not.toHaveText(name)
    await expect(heading).toBeInViewport({ ratio: 1 })
    await expect(parts).toHaveCount(0)
    await lea.getByRole('button', { name: 'Undo' }).first().click()
    await expect(heading).toHaveText(name)
  })
}

test('the whole review by keyboard, with undo, to a calm end', async ({ lea }) => {
  await lea.goto('/review')
  await settled(lea)
  const heading = lea.getByRole('heading', { level: 2 })
  const first = (await heading.textContent())!
  await lea.keyboard.press('?')
  await expect(lea.getByRole('dialog')).toContainText('Accept')
  await inspect(lea, 'keys dialog')
  await lea.keyboard.press('Escape')
  await expect(lea.getByRole('dialog')).toBeHidden()
  await lea.keyboard.press('2')
  await expect(lea.getByRole('radio').nth(1)).toBeChecked()
  await lea.keyboard.press('ArrowRight')
  await expect(heading).not.toHaveText(first)
  await lea.keyboard.press('ArrowLeft')
  await expect(heading).toHaveText(first)
  await lea.keyboard.press('1')
  await lea.keyboard.press('Enter')
  await expect(heading).not.toHaveText(first)
  await lea.keyboard.press('u')
  await expect(heading).toHaveText(first)

  const end = lea.getByText('All sorted.')
  for (let i = 0; i < 40 && !(await end.isVisible()); i++) {
    const none = lea.getByRole('button', { name: 'None of these' })
    if (await none.isVisible()) await none.click()
    else {
      await lea.keyboard.press('1')
      await lea.keyboard.press('Enter')
    }
    await lea.waitForTimeout(30)
  }
  await expect(end).toBeVisible()
  await expect(lea.getByText(/will sort themselves from now on/)).toBeVisible()
  await lea.reload()
  await expect(lea.getByText('Nothing to review.')).toBeVisible()
})

test('review works with a thumb', async ({ marco }) => {
  await marco.setViewportSize(PHONE)
  await marco.goto('/review')
  await inspect(marco, 'review on a phone')
})
