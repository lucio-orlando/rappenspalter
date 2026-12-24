import { expect, headers, settled, signIn, test } from './people.ts'

const money = 'You kept'

test('a login that ends in one window takes the numbers out of the others', async ({ guest, problems }) => {
  await signIn(guest, 'marco')
  const other = await guest.context().newPage()
  await other.goto('/bills')
  await guest.goto('/')
  await expect(guest.getByRole('heading', { level: 1 })).toContainText(money)
  await other.getByRole('button', { name: 'Log out' }).click()
  await expect(other).toHaveURL(/\/login/)
  await expect(guest).toHaveURL(/\/login/)
  await guest.goBack()
  await expect(guest.getByText(money)).toHaveCount(0)
  // Another person logs in: the first window follows them.
  await signIn(guest, 'marco')
  await guest.goto('/bills')
  await other.getByLabel('Email').fill('lea@example.com')
  await other.getByLabel('Password').fill('rappenspalter')
  await other.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(guest).toHaveURL(/\/month\//)
  problems.splice(0)
})

test('a login that ended elsewhere shows the login at the next step, whatever it was', async ({ guest, problems }) => {
  await signIn(guest, 'lea')
  await guest.goto('/review')
  await settled(guest)
  expect((await guest.request.post('/api/auth/logout', { headers })).ok()).toBe(true)
  await guest.keyboard.press('c')
  await guest.keyboard.type('trav')
  await guest.keyboard.press('Enter')
  await expect(guest.getByRole('dialog')).toHaveCount(0)
  await guest.keyboard.press('Enter')
  await expect(guest).toHaveURL(/\/login/)
  expect(problems.splice(0).join()).toContain('401')
})

test('Review shows what is there now when somebody comes back to it', async ({ guest }) => {
  await signIn(guest, 'lea')
  await guest.goto('/review')
  await settled(guest)
  const heading = guest.getByRole('heading', { level: 2 })
  const first = (await heading.textContent())!
  await guest.keyboard.press('c')
  await guest.keyboard.type('trav')
  await guest.keyboard.press('Enter')
  const saved = guest.waitForResponse('**/api/transactions/category')
  await expect(guest.getByRole('dialog')).toHaveCount(0)
  await guest.keyboard.press('Enter')
  const { undo } = (await (await saved).json()) as { undo: object }
  await expect(heading).not.toHaveText(first)
  const second = (await heading.textContent())!
  const main = guest.getByRole('navigation', { name: 'Main' })
  await main.getByRole('link', { name: 'Month' }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toContainText(money)
  await main.getByRole('link', { name: /^Review/ }).click()
  await settled(guest)
  await expect(heading).toHaveText(second)
  expect((await guest.request.post('/api/transactions/undo', { data: undo, headers })).status()).toBe(204)
})

test('closing a row keeps the category that was picked, for this row', async ({ guest }) => {
  await signIn(guest, 'lea')
  await guest.goto('/rows?q=Starbucks')
  const row = guest.getByRole('button', { name: /^Starbucks/ }).first()
  await row.click()
  await guest.getByRole('dialog').getByRole('button', { name: /^Category:/ }).click()
  await guest.keyboard.type('dentist')
  await guest.keyboard.press('Enter')
  await expect(guest.getByRole('button', { name: /^All \d+ from Starbucks$/ })).toBeVisible()
  await guest.getByRole('button', { name: 'Close' }).last().click()
  await expect(guest.getByText('Only this row changed.')).toBeVisible()
  await expect(row).toContainText('Dentist')
  await guest.getByRole('button', { name: 'Undo' }).click()
  await expect(row).toContainText('Restaurants')
})

test('a file where purchases look like income is asked about', async ({ guest }) => {
  await signIn(guest, 'marco')
  const { id } = (await (await guest.request.post('/api/accounts', { data: { name: 'New plastic', kind: 'BANK', owner: 'me', iban: null }, headers })).json()) as { id: string }
  await guest.goto('/import')
  const csv = ['Date;Text;Amount', ...['SBB Bern;12.40', 'Starbucks Zug;8.90', 'Coiffeur Rita;65.00', 'Migros Bern;44.10'].map((line, i) => `0${i + 1}.11.2026;${line}`)].join('\n')
  await guest.getByTestId('files').setInputFiles({ name: 'card.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await guest.getByRole('button', { name: 'New plastic' }).click()
  await expect(guest.getByText('received', { exact: true })).toHaveCount(4)
  await expect(guest.getByRole('button', { name: 'Yes, this is right' })).toBeDisabled()
  await guest.getByRole('button', { name: 'Yes, I paid these' }).click()
  await expect(guest.getByText('paid', { exact: true })).toHaveCount(4)
  await guest.getByRole('button', { name: 'Yes, this is right' }).click()
  await expect(guest.getByRole('button', { name: 'Import 4 transactions' })).toBeVisible()
  await guest.request.delete(`/api/accounts/${id}`, { headers })
})
