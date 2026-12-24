import type { Page } from '@playwright/test'
import type { OverviewDto, YearDto } from '../../../packages/core/src/index.js'
import { expect, inspect, PHONE, signIn, test } from './people.ts'

const get = async <T>(page: Page, path: string) => (await (await page.request.get(`/api/${path}`)).json()) as T
const francs = (rappen: number) => `CHF ${rappen < 0 && Math.round(-rappen / 100) !== 0 ? '−' : ''}${Math.round(Math.abs(rappen) / 100).toLocaleString('en-US').replaceAll(',', '’')}`
const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [{ width: 360, height: 740 }, PHONE, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const section = (page: Page, name: string) => page.getByRole('region', { name })
const months = (page: Page) => page.getByRole('list', { name: 'Month by month' })

test('the year adds up its months', async ({ guest }) => {
  await signIn(guest, 'lea')
  const year = await get<YearDto>(guest, 'years/2026')
  await guest.goto('/year/2026')
  await expect(title(guest)).toContainText(year.totals.kept < 0 ? 'You spent' : 'You kept')
  await expect(title(guest)).toContainText(francs(Math.abs(year.totals.kept)))
  await expect(title(guest)).toContainText('in 2026 so far')
  await expect(months(guest).getByRole('link')).toHaveCount(year.months.length)
  let sum = 0
  for (const { month } of year.months) {
    const { totals } = await get<OverviewDto>(guest, `overview/${month}`)
    sum += totals.kept
    await expect(months(guest).locator(`a[href="/month/${month}"]`)).toContainText(francs(totals.kept))
  }
  expect(sum).toBe(year.totals.kept)
  await expect(guest.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Month' })).toHaveAttribute('aria-current', 'page')
  for (const name of ['What changed', 'What was worth it', 'What you saved', 'Tags']) await expect(section(guest, name)).toBeVisible()
  for (const tag of year.tags) await expect(section(guest, 'Tags').getByRole('link', { name: tag.name })).toBeVisible()
  await look(guest, 'year')
})

test('it says when there is nothing to compare', async ({ guest }) => {
  await signIn(guest, 'lea')
  await guest.goto('/year/2026')
  await expect(section(guest, 'What changed')).toContainText('nothing to compare with yet')
  await expect(section(guest, 'What changed').getByRole('listitem')).toHaveCount(0)

  // With more years behind them there is something to show, a hidden category by its name too.
  const categories = await get<{ id: string; name: string; key: string }[]>(guest, 'categories')
  const [first, second] = ['travel', 'groceries'].map((key) => categories.find((c) => c.key === key)!)
  const year = await get<YearDto>(guest, 'years/2026')
  const changes = { months: 5, changes: [{ categoryId: first!.id, actual: 320_000, before: 200_000, difference: 120_000 }, { categoryId: second!.id, actual: 400_000, before: 460_000, difference: -60_000 }], unsorted: 34_000 }
  await guest.route('**/api/years/2026', (route) => route.fulfill({ json: { ...year, changes, totals: { ...year.totals, kept: -250_000 } } }))
  await guest.reload()
  await expect(section(guest, 'What changed')).toContainText('Compared with 2025, over the 5 months both years have')
  await expect(section(guest, 'What changed').getByRole('listitem').first()).toContainText(`${first!.name} CHF 1’200 more`)
  await expect(section(guest, 'What changed').getByRole('listitem').last()).toContainText(`${second!.name} CHF 600 less`)
  await expect(title(guest)).toContainText('You spent CHF 2’500 more than came in')
  await expect(section(guest, 'What changed')).toContainText('CHF 340 from the compared months is in no category yet')
  await look(guest, 'year with changes and a minus')
})

test('Month leads to the year and back', async ({ guest }) => {
  await signIn(guest, 'lea')
  await guest.goto('/month/2026-11')
  await guest.getByRole('link', { name: 'The whole year 2026' }).click()
  await expect(guest).toHaveURL(/\/year\/2026$/)
  await guest.getByRole('link', { name: 'Go to 2025' }).click()
  await expect(guest).toHaveURL(/\/year\/2025$/)
  await expect(title(guest)).toContainText('in 2025')
  await expect(title(guest)).not.toContainText('so far')
  // No arrow into nothing.
  await expect(guest.getByRole('link', { name: 'Go to 2024' })).toHaveCount(0)
  await guest.keyboard.press('ArrowRight')
  await expect(guest).toHaveURL(/\/year\/2026$/)
  await months(guest).locator('a[href="/month/2026-03"]').click()
  await expect(guest).toHaveURL(/\/month\/2026-03$/)
  await expect(guest.getByRole('link', { name: 'The whole year 2026' })).toBeVisible()
})

test('an unknown year leads somewhere useful', async ({ guest }) => {
  await signIn(guest, 'lea')
  for (const address of ['/year/2031', '/year/20x6', '/year/0000']) {
    await guest.goto(address)
    await expect(guest).toHaveURL(/\/year\/2026$/)
    await expect(title(guest)).toContainText('2026')
  }
  // Nothing imported yet: one sentence and the way there.
  await signIn(guest, 'noa')
  await guest.goto('/year/2026')
  await expect(guest.getByText('Import a bank file.')).toBeVisible()
  await expect(guest.getByRole('link', { name: 'Import a file' })).toBeVisible()
})
