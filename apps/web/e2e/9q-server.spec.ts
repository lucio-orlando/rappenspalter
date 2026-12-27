import { readFileSync } from 'node:fs'
import path from 'node:path'
import type { Browser, Page } from '@playwright/test'
import { codeAt } from '../../api/src/auth/totp.ts'
import { SERVER } from '../playwright.config.ts'
import { expect, inspect, layout, test } from './people.ts'

// The whole story of a server on the internet, from the first visit to a lost phone.
const HOME = `https://money.localhost:${SERVER}`
test.use({ ignoreHTTPSErrors: true })
test.describe.configure({ mode: 'serial' })

const FIRST = 'violet tractor sings 88 waltzes', SECOND = 'nineteen quiet lamps under Bern'
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const mails = () => JSON.parse(readFileSync(path.resolve('../../.data/rappen_server-mails.json'), 'utf8')) as { to: string; text: string }[]

async function look(page: Page, where: string) {
  const found: string[] = []
  for (const [width, height] of [[360, 740], [768, 1024], [1440, 900]] as const) {
    await page.setViewportSize({ width, height })
    for (const problem of await layout(page)) found.push(`${where} at ${width}: ${problem}`)
  }
  expect(found).toEqual([])
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme })
    await inspect(page, `${where}, ${colorScheme}`)
  }
}

/** The phone: each code counts once, so it is always one half minute ahead of the last. */
let key = '', used = 0
async function phone() {
  const now = Math.floor(Date.now() / 30_000)
  const step = Math.max(now - 1, used + 1)
  // Not before the server would take it.
  while (step > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 500))
  used = step
  return codeAt(key, step * 30_000)
}
let codes: string[] = []
const login = async (page: Page, password: string) => {
  await page.goto(`${HOME}/login`)
  await page.getByLabel('Email').fill('anna@example.com')
  await page.getByLabel('Password').fill(password)
  await press(page, 'Log in')
}
const visitor = async (browser: Browser) => (await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 } })).newPage()

test('moving in needs the setup code, a good password, and a phone', async ({ guest, problems }) => {
  test.setTimeout(120_000)
  await guest.goto(`${HOME}/`)
  await expect(title(guest)).toHaveText('Welcome. Who are you?')
  await expect(guest.getByText('Everything stays on this server.')).toBeVisible()
  await look(guest, 'you')
  await guest.getByLabel('Setup code').fill('a wrong code')
  await guest.getByLabel('Your first name').fill('Anna')
  await guest.getByLabel('Email').fill('anna@example.com')
  await guest.getByLabel('Password', { exact: true }).fill('passwort123')
  await press(guest, 'Next')
  await expect(guest.getByText('At least 12 characters.', { exact: true })).toBeVisible()
  await guest.getByLabel('Password', { exact: true }).fill('passwort12345')
  await press(guest, 'Next')
  await guest.getByLabel('Their first name').fill('Ben')
  await press(guest, 'Next')
  // What was typed on the first page is put right on the first page.
  await expect(title(guest)).toHaveText('Welcome. Who are you?')
  await expect(guest.getByText('That is not the setup code.')).toBeVisible()
  await guest.getByLabel('Setup code').fill('open-sesame-2026')
  await press(guest, 'Next')
  await press(guest, 'Next')
  await expect(title(guest)).toHaveText('Welcome. Who are you?')
  await expect(guest.getByText('This password is too easy to guess')).toBeVisible()
  await guest.getByLabel('Password', { exact: true }).fill(FIRST)
  await press(guest, 'Next')
  await press(guest, 'Next')
  expect(problems.splice(0).join()).toContain('400')

  await expect(title(guest)).toHaveText('Your phone as a second key')
  await look(guest, 'needs an app')
  // Nothing opens before that.
  await guest.goto(`${HOME}/bills`)
  await expect(guest).toHaveURL(`${HOME}/login`)
  await guest.goto(`${HOME}/second-step`)
  await press(guest, 'I have one')
  await expect(guest.getByRole('img', { name: 'Picture for the authenticator app' })).toBeVisible()
  await look(guest, 'the picture')
  key = (await guest.getByTestId('key').innerText()).replaceAll(' ', '')
  await guest.getByLabel('Code from the app').fill('000000')
  await press(guest, 'Check the code')
  await expect(guest.getByRole('alert')).toBeVisible()
  expect(problems.splice(0).join()).toContain('400')
  await guest.getByLabel('Code from the app').fill(await phone())
  await press(guest, 'Check the code')
  await expect(guest.getByText('For the day your phone is gone')).toBeVisible()
  codes = await guest.getByTestId('codes').getByRole('listitem').allInnerTexts()
  expect(codes).toHaveLength(10)
  await look(guest, 'recovery codes')
  await expect(guest.getByRole('button', { name: 'Done' })).toBeDisabled()
  await guest.getByLabel('I have put them in a safe place').check()
  await press(guest, 'Done')
  await expect(title(guest)).toHaveText('Which accounts do you use?')
  await press(guest, 'Finish later')
  await expect(guest).toHaveURL(`${HOME}/`)
})

test('a login asks for the phone, and shows up on the page about security', async ({ guest, browser, problems }) => {
  test.setTimeout(120_000)
  await login(guest, FIRST)
  await expect(title(guest)).toHaveText('And now the code')
  await look(guest, 'the code')
  await guest.getByLabel('Code from the app').fill('123')
  await press(guest, 'Log in')
  await expect(guest.getByRole('alert')).toBeVisible()
  expect(problems.splice(0).join()).toContain('400')
  await guest.getByLabel('Code from the app').fill(await phone())
  await press(guest, 'Log in')
  await expect(guest).toHaveURL(`${HOME}/`)
  const cookies = await guest.context().cookies(HOME)
  expect(cookies.map((c) => [c.name.startsWith('__Host-'), c.httpOnly, c.secure, c.sameSite])).toEqual(cookies.map(() => [true, true, true, 'Strict']))

  // Without the phone, on another device.
  const other = await visitor(browser)
  await login(other, FIRST)
  await press(other, 'I do not have my phone')
  await look(other, 'recovery code')
  await other.getByLabel('Recovery code').fill(codes[0]!)
  await press(other, 'Log in')
  await expect(other).toHaveURL(`${HOME}/`)

  await guest.goto(`${HOME}/household`)
  await guest.getByRole('link', { name: /^Login and security/ }).click()
  await expect(title(guest)).toHaveText('Login and security')
  await expect(guest.getByText('9 recovery codes are left.')).toBeVisible()
  await expect(guest.getByText('Recovery code used')).toBeVisible()
  await look(guest, 'login and security')
  await guest.getByRole('button', { name: /^Log out Chrome/ }).first().click()
  await expect(guest.getByText('That login has ended.')).toBeVisible()
  await other.goto(`${HOME}/bills`)
  await expect(other).toHaveURL(`${HOME}/login`)
  await other.context().close()

  await press(guest, 'Make new recovery codes')
  const dialog = guest.getByRole('dialog')
  await dialog.getByLabel('Current password').fill(FIRST)
  await dialog.getByLabel('Code from the app, or a recovery code').fill(codes[1]!)
  await look(guest, 'proof')
  await dialog.getByRole('button', { name: 'Next' }).click()
  await expect(dialog.getByTestId('codes').getByRole('listitem')).toHaveCount(10)
  codes = await dialog.getByTestId('codes').getByRole('listitem').allInnerTexts()
  await dialog.getByLabel('I have put them in a safe place').check()
  await dialog.getByRole('button', { name: 'Done' }).click()
  await expect(guest.getByText('10 recovery codes are left.')).toBeVisible()

  // A new password needs the phone too. (The same again, so that the tests below still know it.)
  await press(guest, 'Change password')
  const change = guest.getByRole('dialog', { name: 'Change password' })
  await change.getByLabel('Current password').fill(FIRST)
  await change.getByLabel('New password').fill(FIRST)
  await change.getByLabel('Code from the app, or a recovery code').fill('000000')
  await look(guest, 'a new password with the phone')
  await change.getByRole('button', { name: 'Save the new password' }).click()
  await expect(change.getByRole('alert')).toBeVisible()
  expect(problems.splice(0).join()).toContain('400')
  await change.getByLabel('Code from the app, or a recovery code').fill(codes.pop()!)
  await change.getByRole('button', { name: 'Save the new password' }).click()
  await expect(change).toBeHidden()
  await expect(guest.getByText('9 recovery codes are left.')).toBeVisible()
})

test('a code for the partner needs the password and the phone, and can be withdrawn', async ({ guest, problems }) => {
  test.setTimeout(120_000)
  await login(guest, FIRST)
  await guest.getByLabel('Code from the app').fill(await phone())
  await press(guest, 'Log in')
  await expect(guest).toHaveURL(`${HOME}/`)
  // The setup is finished, so the easy way right after a login is over.
  await guest.evaluate(() => fetch('/api/setup/step', { method: 'PUT', headers: { 'x-rappen': '1', 'content-type': 'application/json' }, body: '{"step":null}' }))
  await guest.goto(`${HOME}/household`)
  await press(guest, 'Make a code for Ben')
  const dialog = guest.getByRole('dialog')
  await expect(dialog.getByText('First show that it is you.')).toBeVisible()
  await look(guest, 'proof for a code')
  await dialog.getByLabel('Current password').fill('wrong')
  await dialog.getByLabel('Code from the app, or a recovery code').fill(codes.at(-1)!)
  await dialog.getByRole('button', { name: 'Next' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await dialog.getByLabel('Current password').fill(FIRST)
  await dialog.getByRole('button', { name: 'Next' }).click()
  codes.pop()
  await expect(guest.getByTestId('code')).toHaveText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
  await look(guest, 'the code for the partner')
  await guest.reload()
  await expect(guest.getByText(/A code for Ben is waiting/)).toBeVisible()
  await look(guest, 'a code is waiting')
  await press(guest, 'Withdraw it')
  await expect(guest.getByRole('button', { name: 'Make a code for Ben' })).toBeVisible()
  await expect(guest.getByRole('button', { name: 'Withdraw it' })).toHaveCount(0)
  expect(problems.splice(0).filter((p) => !p.includes('400'))).toEqual([])
})

test('a forgotten password comes back by mail, and the phone is still needed', async ({ guest, problems }) => {
  test.setTimeout(120_000)
  await guest.goto(`${HOME}/login`)
  await guest.getByRole('link', { name: 'Forgot your password?' }).click()
  await look(guest, 'forgot')
  await guest.getByLabel('Email').fill('anna@example.com')
  await press(guest, 'Send the link')
  await expect(title(guest)).toHaveText('Look into your mailbox')
  await look(guest, 'sent')
  const link = () => mails().flatMap((m) => /https:\S+\/reset#\S+/.exec(m.text)?.[0] ?? []).at(-1)
  await expect.poll(link).toBeTruthy()
  await guest.goto(link()!)
  await expect(title(guest)).toHaveText('Choose a new password')
  // Not in the address, not in the history.
  await expect(guest).toHaveURL(`${HOME}/reset`)
  await look(guest, 'reset')
  await guest.getByLabel('New password').fill('annaannaanna')
  await press(guest, 'Save the new password')
  await expect(guest.getByRole('alert')).toContainText('too easy to guess')
  await guest.getByLabel('New password').fill(SECOND)
  await press(guest, 'Save the new password')
  await expect(title(guest)).toHaveText('Your new password counts')
  await guest.getByRole('link', { name: 'Go to the login' }).click()
  await login(guest, FIRST)
  await expect(guest.getByRole('alert')).toContainText('do not match')
  expect(problems.splice(0)).toHaveLength(2)
  await login(guest, SECOND)
  await expect(title(guest)).toHaveText('And now the code')
  await press(guest, 'I do not have my phone')
  await guest.getByLabel('Recovery code').fill(codes[0]!)
  await press(guest, 'Log in')
  await expect(guest).toHaveURL(`${HOME}/`)
  await guest.goto(link()!)
  await guest.getByLabel('New password').fill(FIRST)
  await press(guest, 'Save the new password')
  await expect(guest.getByRole('alert')).toContainText('This link is not valid any more')
  expect(problems.splice(0).join()).toContain('400')
  for (const { text } of mails()) expect(text).not.toMatch(/Ben|CHF/)
})

test('every text fits in every language', async ({ guest }) => {
  test.setTimeout(150_000)
  for (const language of ['de', 'it', 'es', 'fr']) {
    await guest.goto(`${HOME}/login`)
    await guest.evaluate((l) => localStorage.setItem('language', l), language)
    for (const where of ['login', 'forgot', 'reset', 'join']) {
      await guest.goto(`${HOME}/${where}`)
      await expect(title(guest)).toBeVisible()
      await look(guest, `${where}, ${language}`)
    }
  }
})
