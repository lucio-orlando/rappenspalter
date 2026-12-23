import { expect, inspect, PHONE, pickCategory, settled, test } from './people.ts'

test('a hidden row is gone for the partner and comes back when shared', async ({ lea, marco }) => {
  await lea.goto('/rows?q=Kino')
  await lea.getByRole('button', { name: /^Kino/ }).first().click()
  await expect(lea.getByRole('dialog')).toBeVisible()
  await inspect(lea, 'row dialog')
  const before = await countRows(marco, 'Kino')
  await lea.getByText('Hidden', { exact: true }).click()
  await expect(lea.getByText('Hidden from Marco.')).toBeVisible()
  expect(await countRows(marco, 'Kino')).toBe(before - 1)
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => countRows(marco, 'Kino')).toBe(before)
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
  const travel = ((await (await lea.request.get('/api/categories')).json()) as { id: string; key: string }[]).find((c) => c.key === 'travel')!.id
  await lea.request.post('/api/categories', { data: { name: 'Camping', parentId: travel }, headers: { 'x-rappen': '1' } })
  await lea.goto('/review')
  await settled(lea)
  const heading = lea.getByRole('heading', { level: 2 })
  const name = (await heading.textContent())!
  await lea.keyboard.press('c')
  await expect(lea.getByRole('combobox')).toBeFocused()
  await lea.keyboard.type('trav')
  await lea.keyboard.press('Enter')
  await expect(lea.getByRole('radio', { name: 'Travel' })).toBeChecked()
  const parts = lea.getByRole('group', { name: 'More exactly, if you like' })
  await inspect(lea, 'review with subcategories')
  await parts.getByRole('button', { name: 'Camping' }).click()
  await expect(lea.getByRole('radio', { name: 'Travel' })).toBeChecked()
  await expect(lea.getByRole('button', { name: 'Accept Travel: Camping' })).toBeVisible()
  await parts.getByRole('button', { name: 'Camping' }).click()
  await expect(lea.getByRole('button', { name: 'Accept Travel', exact: true })).toBeVisible()
  // Picked with the mouse, Enter accepts and does not open the list again.
  await lea.getByRole('button', { name: 'All categories' }).click()
  await lea.getByRole('dialog').getByRole('option', { name: 'Travel: Camping' }).click()
  await expect(lea.getByRole('button', { name: 'Accept Travel: Camping' })).toBeFocused()
  await lea.keyboard.press('Enter')
  await expect(heading).not.toHaveText(name)
  await lea.getByRole('button', { name: 'Undo' }).first().click()
  await expect(heading).toHaveText(name)
})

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
