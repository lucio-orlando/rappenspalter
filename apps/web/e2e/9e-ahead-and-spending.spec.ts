import type { Page } from '@playwright/test'
import { expect, inspect, PHONE, pickCategory, settled, test } from './people.ts'

const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [{ width: 360, height: 740 }, PHONE, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
const main = (page: Page) => page.getByRole('navigation', { name: 'Main' })

test('ahead: works from the imports, then with a salary, and is kept for both', async ({ lea, marco }) => {
  await lea.goto('/')
  await main(lea).getByRole('link', { name: 'Ahead' }).click()
  const heading = lea.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('The next 12 months')
  const result = lea.getByRole('region', { name: 'What to expect' })
  await expect(result).toContainText('In a year you keep')
  await look(lea, 'ahead')
  await lea.getByLabel('Net salary, Lea').fill('6000')
  await lea.getByRole('group', { name: 'Payments a year, Lea' }).getByText('13').click()
  await lea.getByLabel('Net salary, Marco').fill('4000')
  await lea.getByLabel('A usual month costs').fill('7000')
  // 13 x 6000 + 12 x 4000 - 12 x 7000, less the yearly bills that are confirmed.
  await expect(lea.getByRole('row', { name: /^Comes in/ })).toContainText('126’000')
  await lea.getByLabel('In your accounts today').fill('20000')
  await expect(result).toContainText('In a year you have')
  await lea.getByLabel('A usual month costs').fill('abc')
  await expect(lea.getByRole('button', { name: 'Save' })).toBeDisabled()
  await lea.getByLabel('A usual month costs').fill('7000')
  await lea.getByRole('button', { name: 'Save' }).click()
  await expect(lea.getByText('Saved for both of you.')).toBeVisible()
  await look(lea, 'ahead with numbers')
  await marco.goto('/ahead')
  await expect(marco.getByLabel('Net salary, Lea')).toHaveValue(/6.?000/)
  await expect(marco.getByRole('region', { name: 'What to expect' })).toContainText('In a year you have')
  // The way to what if, and back.
  await marco.getByRole('navigation', { name: 'Ahead' }).getByRole('link', { name: 'What if' }).click()
  await expect(marco.getByRole('heading', { level: 1 })).toHaveText('What if')
  await marco.getByRole('navigation', { name: 'Ahead' }).getByRole('link', { name: 'Forecast' }).click()
  await expect(marco.getByRole('heading', { level: 1 })).toHaveText('The next 12 months')
})

test('ahead takes the salary it sees in the imports with one click', async ({ marco }) => {
  await marco.goto('/ahead')
  await marco.getByLabel('Net salary, Marco').fill('')
  const offer = marco.getByRole('button', { name: /^Use CHF/ }).last()
  const amount = (await offer.textContent())!.match(/CHF.([\d’]+)/)![1]!
  await offer.click()
  await expect(marco.getByLabel('Net salary, Marco')).toHaveValue(new RegExp(`^${amount.replace('’', '.?')}`))
})

test('all spending is one click away, and can be filtered down to one thing', async ({ lea }) => {
  await lea.goto('/')
  await main(lea).getByRole('link', { name: 'Spending' }).click()
  const heading = lea.getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Spending')
  await expect(main(lea).getByRole('link', { name: 'Spending' })).toHaveAttribute('aria-current', 'page')
  await look(lea, 'spending')
  const parts = lea.getByRole('list', { name: 'Where it went' })
  await parts.getByRole('link').first().click()
  await expect(heading).not.toHaveText('Spending')
  await lea.getByRole('button', { name: 'Clear all filters' }).click()
  await expect(heading).toHaveText('Spending')

  await lea.getByRole('button', { name: 'More filters' }).click()
  await lea.getByLabel('From day').fill('2026-10-01')
  await lea.getByLabel('To day').fill('2026-11-30')
  await lea.getByLabel('At least').fill('200')
  await lea.getByLabel('Order').selectOption('Largest first')
  await settled(lea)
  await look(lea, 'spending with every filter')
  const amounts = (await lea.locator('main [data-amount]').evaluateAll((all) => all.map((e) => Number(e.getAttribute('data-amount'))))) as number[]
  expect(amounts.length).toBeGreaterThan(1)
  expect(amounts.every((a) => Math.abs(a) >= 20000)).toBe(true)
  expect(amounts).toEqual([...amounts].sort((a, b) => a - b))
  // Closed, the filters are still in sight and can be taken away one by one.
  await lea.getByRole('button', { name: 'Fewer filters' }).click()
  await lea.getByRole('button', { name: 'Remove filter: at least CHF 200' }).click()
  await expect(lea.getByRole('button', { name: /^Remove filter: at least/ })).toHaveCount(0)
  await expect(lea.getByRole('button', { name: /^Remove filter: from/ })).toBeVisible()
  // A link or a reload keeps everything.
  await lea.reload()
  await expect(lea.getByRole('button', { name: /^Remove filter: from/ })).toBeVisible()
})

test('income and everything are one click further, and a category that is no spending is found', async ({ lea }) => {
  await lea.goto('/')
  await main(lea).getByRole('link', { name: 'Spending' }).click()
  await lea.getByText('Income', { exact: true }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Income')
  await lea.getByText('Spending', { exact: true }).last().click()
  await pickCategory(lea.getByRole('button', { name: /^Category:/ }), 'Income')
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Income')
  await expect(lea.getByText('No rows match')).toHaveCount(0)
})

test('without a hit the way back is there', async ({ lea }) => {
  await lea.goto('/rows?q=nothinglikethis')
  await lea.getByRole('button', { name: 'Clear all', exact: true }).click()
  await expect(lea.getByLabel('Search')).toHaveValue('')
  await expect(lea.getByText('No rows match')).toHaveCount(0)
})

test('a search that is still being typed is never set back', async ({ lea }) => {
  await lea.goto('/rows?type=spending')
  const field = lea.getByLabel('Search')
  await field.pressSequentially('migros a', { delay: 120 })
  await settled(lea)
  await expect(field).toHaveValue('migros a')
  await expect(lea).toHaveURL(/q=migros(\+|%20)a/)
})
