import type { Page } from '@playwright/test'
import { FRESH, HOST } from '../playwright.config.ts'
import { expect, headers, inspect, layout, sample, settled, test } from './people.ts'

const HOME = `http://${HOST}:${FRESH}`
const SIZES = [[360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900], [720, 450]] as const

/** Every step at every size, in light and dark, before the story goes on. */
async function look(page: Page, where: string) {
  const found: string[] = []
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    for (const problem of await layout(page)) found.push(`${where} at ${width}: ${problem}`)
  }
  expect(found).toEqual([])
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme })
    await inspect(page, `${where}, ${colorScheme}`)
  }
}
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const press = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' }).click()

test('a new installation leads two people from nothing to their first month', async ({ guest, problems }) => {
  await guest.goto(`${HOME}/`)
  await expect(guest).toHaveURL(`${HOME}/setup`)
  await expect(title(guest)).toHaveText('Welcome. Who are you?')
  await look(guest, 'you')
  // In another language from the first step on.
  for (const [language, heading, label] of [['de', 'Willkommen. Wer bist du?', 'Sprache'], ['it', 'Ti diamo il benvenuto. Chi sei?', 'Lingua'], ['es', 'Te damos la bienvenida. ¿Quién eres?', 'Idioma'], ['fr', 'Bienvenue. Qui es-tu ?', 'Langue']] as const) {
    await guest.getByRole('combobox').selectOption(language)
    await expect(title(guest)).toHaveText(heading)
    await expect(guest.getByRole('combobox', { name: label })).toHaveValue(language)
    await look(guest, `you, ${language}`)
  }
  await guest.getByRole('combobox').selectOption('en')
  await expect(title(guest)).toHaveText('Welcome. Who are you?')
  await guest.getByLabel('Your first name').fill('Anna')
  await guest.getByLabel('Email').fill('anna@example.com')
  await guest.getByLabel('Password', { exact: true }).fill('too short')
  await press(guest, 'Next')
  await expect(guest.getByText('At least 10 characters.')).toBeVisible()
  await guest.getByLabel('Password', { exact: true }).fill('a long password')
  await press(guest, 'Next')

  await expect(title(guest)).toHaveText('Who do you share your money with?')
  await look(guest, 'partner')
  await press(guest, 'Back')
  await expect(guest.getByLabel('Your first name')).toHaveValue('Anna')
  await press(guest, 'Next')
  await guest.getByLabel('Their first name').fill('Ben')
  await press(guest, 'Next')

  await expect(title(guest)).toHaveText('Which accounts do you use?')
  await guest.getByLabel('Name').fill('Our account')
  await press(guest, 'Add account')
  await expect(guest.getByRole('alert')).toHaveText('Choose one.')
  await guest.getByText('Bank account', { exact: true }).click()
  await guest.getByLabel(/^IBAN/).fill('CH26 0900 0000 0000 0000 2')
  await press(guest, 'Add account')
  await expect(guest.getByText('This IBAN is not complete or has a typing mistake.')).toBeVisible()
  await guest.getByLabel(/^IBAN/).fill('')
  await press(guest, 'Add account')
  await press(guest, 'Add another account')
  await guest.getByLabel('Name').fill('Wrong one')
  await guest.getByText('Credit card', { exact: true }).click()
  await guest.getByText('Only me').click()
  await press(guest, 'Add account')
  await press(guest, 'Remove Wrong one')
  await expect(guest.getByRole('button', { name: 'Remove Wrong one' })).toHaveCount(0)
  // Closing the window is no reason to start again.
  await guest.goto(`${HOME}/bills`)
  await expect(guest).toHaveURL(`${HOME}/setup`)
  await expect(guest.getByText('Our account')).toBeVisible()
  await press(guest, 'Next')

  await expect(title(guest)).toHaveText('What Ben can see')
  await guest.getByText('Dark', { exact: true }).click()
  await expect(guest.locator('html')).toHaveAttribute('data-theme', 'dark')
  await guest.getByText('Like the device').click()
  await press(guest, 'Next')

  await expect(title(guest)).toHaveText('Your first bank file')
  await guest.getByTestId('files').setInputFiles(sample('household-account-overlap.camt053.xml'))
  await press(guest, 'Our account')
  await press(guest, /^Import \d+/)
  await expect(guest.getByText(/imported\./)).toBeVisible()
  await press(guest, 'Next')

  // The salary for the forecast: a wrong amount stops, and what is saved is there again after going back.
  await expect(title(guest)).toHaveText('What do you earn?')
  await expect(guest.getByLabel('Net salary, Ben')).toHaveCount(0)
  await expect(guest.getByRole('button', { name: 'Do this later' })).toBeVisible()
  await guest.getByLabel('Net salary, Anna').fill('abc')
  await expect(guest.getByRole('button', { name: 'Next' })).toBeDisabled()
  await guest.getByLabel('Net salary, Anna').fill('5400')
  await guest.getByRole('group', { name: 'Payments a year, Anna' }).getByText('13').click()
  await guest.getByLabel('A usual month costs').fill('4000')
  await press(guest, 'Next')
  await expect(title(guest)).toHaveText('Ready, Anna.')
  await press(guest, 'Back')
  await expect(guest.getByLabel('Net salary, Anna')).toHaveValue('5400.00')
  await press(guest, 'Next')

  await expect(title(guest)).toHaveText('Ready, Anna.')
  await press(guest, 'Make a code for Ben')
  await expect(guest.getByTestId('code')).toHaveText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
  await look(guest, 'ready')

  // Ben sits at the same computer.
  await press(guest, 'Ben is here now')
  await expect(guest).toHaveURL(`${HOME}/join`)
  await expect(guest.getByLabel('Code')).toHaveValue(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
  await guest.getByLabel('Email').fill('anna@example.com')
  await guest.getByLabel('Password', { exact: true }).fill('another password')
  await press(guest, 'Join')
  await expect(guest.getByRole('alert')).toContainText('already used here')
  expect(problems.splice(0).join()).toContain('409')
  // Ben would rather read German, and the code stays where it is.
  await guest.getByRole('combobox', { name: 'Language' }).selectOption('de')
  await expect(title(guest)).toHaveText('Schön, dass du da bist.')
  await expect(guest.getByLabel('Code')).toHaveValue(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
  await guest.getByLabel('E-Mail').fill('ben@example.com')
  await guest.getByLabel('Passwort', { exact: true }).fill('another password')
  await press(guest, 'Mitmachen')
  await expect(title(guest)).toHaveText('Welche Konten benutzt ihr?')
  await guest.context().clearCookies()
  await guest.goto(`${HOME}/login`)
  await guest.evaluate(() => localStorage.clear())
  await guest.goto(`${HOME}/login`)
  await guest.getByLabel('Email').fill('ben@example.com')
  await guest.getByLabel('Password').fill('another password')
  await press(guest, 'Log in')
  await expect(title(guest)).toHaveText('Welche Konten benutzt ihr?')
  await guest.request.put(`${HOME}/api/auth/language`, { data: { language: 'en' }, headers })
  await guest.reload()
  await expect(title(guest)).toHaveText('Which accounts do you use?')
  await expect(guest.getByText('Our account')).toBeVisible()
  await press(guest, 'Next')
  await expect(title(guest)).toHaveText('What Anna can see')
  await press(guest, 'Next')
  await press(guest, 'Go on without another file')
  // Ben adds their own, and Anna's stays as it is.
  await expect(title(guest)).toHaveText('What do you earn?')
  await expect(guest.getByLabel('A usual month costs')).toHaveValue('4000.00')
  await guest.getByLabel('Net salary, Ben').fill('4000')
  await press(guest, 'Next')
  await expect(title(guest)).toHaveText('Ready, Ben.')
  await expect(guest.getByRole('button', { name: /code/ })).toHaveCount(0)
  await press(guest, 'Go to your month')
  await expect(title(guest)).toContainText('CHF')
  // With a month or two of data the picture stays in its place.
  for (const width of [360, 768, 1440]) {
    await guest.setViewportSize({ width, height: 900 })
    expect(await layout(guest), `the first months at ${width}`).toEqual([])
  }
  await guest.goto(`${HOME}/ahead`)
  await expect(guest.getByLabel('Net salary, Anna')).toHaveValue('5400.00')
  await expect(guest.getByLabel('Net salary, Ben')).toHaveValue('4000.00')
})

test('afterwards nobody can set it up again, and the setup can be opened from the household', async ({ guest }) => {
  await guest.goto(`${HOME}/setup`)
  await expect(guest).toHaveURL(`${HOME}/login`)
  await expect(guest.getByRole('link', { name: 'I have a code' })).toHaveCount(0)
  await guest.getByLabel('Email').fill('anna@example.com')
  await guest.getByLabel('Password').fill('a long password')
  await press(guest, 'Log in')
  await expect(title(guest)).toContainText('CHF')
  await guest.goto(`${HOME}/household`)
  await press(guest, 'Go through the setup again')
  await expect(title(guest)).toHaveText('Which accounts do you use?')
  await press(guest, 'Finish later')
  await settled(guest)
  await expect(title(guest)).toContainText('CHF')
})

test('every step fits every size, in light and dark', async ({ guest }) => {
  test.setTimeout(120_000)
  await guest.goto(`${HOME}/join`)
  await look(guest, 'join')
  const answer = await guest.request.post(`${HOME}/api/auth/login`, { data: { email: 'anna@example.com', password: 'a long password' }, headers })
  expect(answer.status()).toBe(204)
  for (const step of ['accounts', 'settings', 'import', 'salary', 'ready']) {
    await guest.request.put(`${HOME}/api/setup/step`, { data: { step }, headers })
    await guest.goto(`${HOME}/setup`)
    await look(guest, step)
    if (step !== 'accounts') continue
    await press(guest, 'Add another account')
    await look(guest, 'one more account')
  }
})

test('an account that is being typed in stays when the partner adds one meanwhile', async ({ guest }) => {
  expect((await guest.request.post(`${HOME}/api/auth/login`, { data: { email: 'anna@example.com', password: 'a long password' }, headers })).status()).toBe(204)
  await guest.request.put(`${HOME}/api/setup/step`, { data: { step: 'accounts' }, headers })
  const [one] = await (await guest.request.get(`${HOME}/api/accounts`)).json()
  let accounts: object[] = []
  await guest.route('**/api/accounts', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: accounts }) : route.fulfill({ status: 409, json: { code: 'invalid' } })))
  await guest.clock.install()
  await guest.goto(`${HOME}/setup`)
  await guest.getByLabel('Name', { exact: true }).fill('Household')
  accounts = [one]
  // Older than a few seconds, the list is asked for again when somebody comes back to the window.
  await guest.clock.fastForward(20_000)
  await guest.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect(guest.getByText(one.name, { exact: true })).toBeVisible()
  await expect(guest.getByLabel('Name', { exact: true })).toHaveValue('Household')
})
