import type { Page } from '@playwright/test'
import { expect, inspect, layout, PHONE, settled, signIn, test } from './people.ts'

const headers = { 'x-rappen': '1' }
const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [{ width: 360, height: 740 }, PHONE, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
/** Other tests enter a plan too, so this one says what it counts with. About 1'000 francs are left a month. */
const plan = async (page: Page) => {
  const before = await (await page.request.get('/api/forecast')).json()
  const people = before.people.map((p: { id: string; name: string }) => ({ id: p.id, salary: p.name === 'Lea' ? 600_000 : 400_000, payments: 12 }))
  await page.request.put('/api/forecast', { data: { people, otherIncome: null, spending: 900_000, balance: null }, headers })
  return () => page.request.put('/api/forecast', { data: before, headers })
}
const goals = async (page: Page) => (await (await page.request.get('/api/goals')).json()) as { id: string; name: string; amount: number; saved: number; month: string }[]
const list = (page: Page) => page.getByRole('list', { name: 'Savings goals' })
const item = (page: Page, name: string) => list(page).getByRole('listitem').filter({ hasText: name })
const open = async (page: Page, name: string) => {
  await list(page).getByRole('button', { name, exact: true }).click()
  return page.getByRole('dialog', { name: 'Change savings goal' })
}
const until = async (dialog: ReturnType<Page['getByRole']>, month: string, year: string) => {
  const when = dialog.getByRole('group', { name: 'By the end of' })
  await when.getByLabel('Year').selectOption(year)
  await when.getByLabel('Month').selectOption({ label: month })
}

test('a goal says what it needs per month and whether it works out', async ({ lea }) => {
  const back = await plan(lea)
  try {
    await lea.goto('/ahead')
    await lea.getByRole('navigation', { name: 'Ahead' }).getByRole('link', { name: 'Goals' }).click()
    await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Savings goals')
    await expect(lea.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Ahead' })).toHaveAttribute('aria-current', 'page')
    const italy = item(lea, 'Holiday in Italy')
    await expect(italy).toContainText('CHF 900 of CHF 3’000')
    await expect(italy).toContainText('until the end of July 2027')
    await expect(italy).toContainText('It works out: put aside CHF 300 a month.')
    await expect(lea.getByText('What is in your accounts today does not.')).toBeVisible()
    await expect(lea.getByText('Goals with an earlier month come first.')).toBeHidden()

    await lea.getByRole('button', { name: 'Add a savings goal' }).click()
    const dialog = lea.getByRole('dialog', { name: 'Add a savings goal' })
    const save = dialog.getByRole('button', { name: 'Save' })
    await expect(save).toBeDisabled()
    await dialog.getByLabel('What is it for?').fill('New roof')
    await dialog.getByLabel('How much it costs').fill('a lot')
    await expect(dialog.getByText('Enter an amount such as 3000.')).toBeVisible()
    for (const [typed, message] of [['0', 'Enter more than 0.'], ['-5', 'Enter more than 0.'], ['30000000', 'Enter CHF 20’000’000 at most.']] as const) {
      await dialog.getByLabel('How much it costs').fill(typed)
      await expect(dialog.getByText(message)).toBeVisible()
    }
    await dialog.getByLabel('Already put aside').fill('-5')
    await expect(dialog.getByText('Enter 0 or more.')).toBeVisible()
    await dialog.getByLabel('Already put aside').fill('')
    await expect(save).toBeDisabled()
    await dialog.getByLabel('How much it costs').fill('30000')
    // A month that is over cannot be picked.
    const when = dialog.getByRole('group', { name: 'By the end of' })
    await when.getByLabel('Year').selectOption('2026')
    await expect(when.getByRole('option', { name: 'November', exact: true })).toBeDisabled()
    await until(dialog, 'December', '2027')
    await look(lea, 'a new savings goal')
    await save.click()
    await expect(dialog).toBeHidden()
    await expect(lea.getByText('Savings goal added.')).toBeVisible()
    const roof = item(lea, 'New roof')
    await expect(roof).toContainText(/Not in time: it needs CHF\s2’500 a month, and what is left over only gets there by the end of \w+ 20\d\d\./)
    await expect(lea.getByText('Goals with an earlier month come first.')).toBeVisible()
    await look(lea, 'savings goals')

    const change = await open(lea, 'New roof')
    await change.getByLabel('How much it costs').fill('900000')
    await change.getByRole('button', { name: 'Save' }).click()
    await expect(roof).toContainText('Not in sight: it needs CHF 75’000 a month')

    // The months under Forecast name a goal in its month.
    await lea.goto('/ahead')
    await expect(lea.getByRole('row', { name: /^July 2027/ })).toContainText('Savings goal: Holiday in Italy')
    await expect(lea.getByRole('row', { name: /^December 2027/ })).toContainText('Savings goal: New roof')
    // A long name of a goal takes its room from the names, never from the amounts: each stays on one line.
    await lea.setViewportSize({ width: 360, height: 740 })
    await settled(lea)
    const lines = await lea.getByRole('row', { name: /^July 2027/ }).locator('td').evaluateAll((cells) => cells.map((cell) => {
      const range = document.createRange()
      range.selectNodeContents(cell)
      return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
    }))
    expect(lines).toEqual([1, 1, 1])
  } finally {
    for (const goal of await goals(lea)) if (goal.name === 'New roof') await lea.request.delete(`/api/goals/${goal.id}`, { headers })
    await back()
  }
})

test('what is put aside is updated', async ({ lea, marco }) => {
  const back = await plan(lea)
  try {
    await lea.goto('/goals')
    const italy = item(lea, 'Holiday in Italy')
    let dialog = await open(lea, 'Holiday in Italy')
    await expect(dialog.getByLabel('Already put aside')).toHaveValue('900.00')
    await dialog.getByLabel('Already put aside').fill('2000')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await expect(italy).toContainText('CHF 2’000 of CHF 3’000')
    await marco.goto('/goals')
    await expect(item(marco, 'Holiday in Italy')).toContainText('CHF 2’000 of CHF 3’000')
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(italy).toContainText('CHF 900 of CHF 3’000')

    dialog = await open(lea, 'Holiday in Italy')
    await dialog.getByLabel('Already put aside').fill('3000')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(italy).toContainText('All of it is put aside.')
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(italy).toContainText('CHF 900 of CHF 3’000')
  } finally {
    await back()
  }
})

test('a goal without a forecast', async ({ guest }) => {
  await signIn(guest, 'noa')
  try {
    await guest.goto('/goals')
    await expect(guest.getByText('Add a savings goal, and see what to put aside each month.')).toBeVisible()
    await inspect(guest, 'no savings goals')
    await guest.getByRole('button', { name: 'Add a savings goal' }).click()
    const dialog = guest.getByRole('dialog', { name: 'Add a savings goal' })
    await dialog.getByLabel('What is it for?').fill('Bicycle')
    await dialog.getByLabel('How much it costs').fill('1200')
    await until(dialog, 'December', '2027')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(item(guest, 'Bicycle')).toContainText('CHF 0 of CHF 1’200')
    await expect(item(guest, 'Bicycle')).toContainText('Put aside CHF 100 a month.')
    await expect(item(guest, 'Bicycle')).not.toContainText('works out')
    await look(guest, 'a savings goal without a forecast')
    await guest.getByRole('main').getByRole('link', { name: 'Go to Forecast' }).click()
    await expect(guest).toHaveURL(/\/ahead$/)
  } finally {
    for (const goal of await goals(guest)) await guest.request.delete(`/api/goals/${goal.id}`, { headers })
  }
})

test('deleting can be undone', async ({ lea }) => {
  // One whose month has passed, as it stands there after a while.
  await lea.request.post('/api/goals', { data: { name: 'Old sofa', amount: 200_000, saved: 50_000, month: '2026-10', restore: true }, headers })
  try {
    await lea.goto('/goals')
    const sofa = item(lea, 'Old sofa')
    await expect(sofa).toContainText('CHF 1’500 is still missing, and there is no whole month left.')
    let dialog = await open(lea, 'Old sofa')
    // Its month is kept, and what is put aside can still be changed.
    await expect(dialog.getByRole('group', { name: 'By the end of' }).getByLabel('Month')).toHaveValue('10')
    // Looking at another year does not lose it.
    const year = dialog.getByRole('group', { name: 'By the end of' }).getByLabel('Year')
    await year.selectOption('2027')
    await dialog.getByRole('group', { name: 'By the end of' }).getByLabel('Month').selectOption({ label: 'March' })
    await year.selectOption('2026')
    await expect(dialog.getByRole('group', { name: 'By the end of' }).getByLabel('Month')).toHaveValue('10')
    await dialog.getByLabel('Already put aside').fill('600')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(sofa).toContainText('CHF 600 of CHF 2’000')
    dialog = await open(lea, 'Old sofa')
    await until(dialog, 'March', '2027')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(sofa).toContainText('until the end of March 2027')
    // Undo puts the month back, although it has passed.
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(sofa).toContainText('until the end of October 2026')

    dialog = await open(lea, 'Old sofa')
    await dialog.getByRole('button', { name: 'Delete' }).click()
    await expect(dialog).toBeHidden()
    await expect(sofa).toHaveCount(0)
    await expect(lea.getByText('Savings goal deleted.')).toBeVisible()
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(sofa).toContainText('CHF 600 of CHF 2’000')
  } finally {
    for (const goal of await goals(lea)) if (goal.name === 'Old sofa') await lea.request.delete(`/api/goals/${goal.id}`, { headers })
  }
})

test('the forecast shows without the goals, and with a bill whose name is one long word', async ({ guest, problems }) => {
  await signIn(guest, 'maxi')
  const forecast = await (await guest.request.get('/api/forecast')).json()
  const name = 'Liegenschaftsunterhaltsruecklagenkontoeinzahlungsvorhabenfonds'
  await guest.route('**/api/forecast', (route) => route.fulfill({ json: { ...forecast, bills: [{ ...forecast.bills[0], month: forecast.from, name, amount: 123_400 }] } }))
  await guest.route('**/api/goals', (route) => route.fulfill({ status: 500, json: { code: 'unexpected' } }))
  await guest.setViewportSize({ width: 360, height: 740 })
  await guest.goto('/ahead')
  await expect(guest.getByText(name)).toBeVisible()
  expect(await layout(guest)).toEqual([])
  expect(problems.splice(0).join()).toContain('500')
})
