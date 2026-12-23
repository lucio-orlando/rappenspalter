import type { Page } from '@playwright/test'
import { expect, inspect, PHONE, test } from './people.ts'

const login = async (page: Page, password = 'rappenspalter', stay = false) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill('marco@example.com')
  await page.getByLabel('Password').fill(password)
  if (stay) await page.getByLabel(/^Stay logged in/).check()
  await page.getByRole('button', { name: 'Log in', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('You kept')
}
const question = (page: Page) => page.getByRole('dialog', { name: 'Are you still there?' })

test('without activity the login ends, after a question', async ({ guest }) => {
  await guest.clock.install()
  await login(guest)
  await guest.goto('/bills')
  await expect(guest.getByRole('heading', { level: 1 })).toBeVisible()
  await guest.clock.fastForward('13:30')
  await expect(question(guest)).toHaveCount(0)
  await guest.clock.fastForward('00:45')
  await expect(question(guest)).toBeVisible()
  for (const size of [PHONE, { width: 1440, height: 900 }]) {
    await guest.setViewportSize(size)
    await inspect(guest, 'still there?')
  }
  const renewed = guest.waitForResponse((r) => r.url().endsWith('/auth/active'))
  await guest.getByRole('button', { name: 'I am here' }).click()
  expect((await renewed).status()).toBe(204)
  await expect(question(guest)).toHaveCount(0)
  await guest.clock.fastForward('13:30')
  await expect(question(guest)).toHaveCount(0)
  await guest.clock.fastForward('02:00')
  await expect(guest).toHaveURL(/\/login/)
  await expect(guest.getByText('You were logged out after 15 minutes without activity.')).toBeVisible()
  await inspect(guest, 'login after a break')
  await guest.goto('/bills')
  await expect(guest).toHaveURL(/\/login/)
})

test('coming back much later shows the login, not the money', async ({ guest }) => {
  await guest.clock.install()
  await login(guest)
  await guest.clock.fastForward('08:00:00')
  await expect(guest).toHaveURL(/\/login/)
})

test('who asks for it stays logged in', async ({ guest }) => {
  await guest.clock.install()
  await login(guest, 'rappenspalter', true)
  const [cookie] = await guest.context().cookies()
  expect(cookie!.expires - Date.now() / 1000).toBeGreaterThan(13 * 86_400)
  await guest.clock.fastForward('05:00:00')
  await expect(question(guest)).toHaveCount(0)
  await guest.goto('/bills')
  await expect(guest).toHaveURL('/bills')
})

test('a password can be changed, which ends the other sessions', async ({ guest, browser, problems }) => {
  const other = await (await browser.newContext()).newPage()
  await login(other)
  await login(guest)
  const change = async (current: string, next: string) => {
    await guest.getByRole('button', { name: 'Change password' }).click()
    const dialog = guest.getByRole('dialog', { name: 'Change password' })
    await dialog.getByLabel('Current password').fill(current)
    await dialog.getByLabel('New password').fill(next)
    await dialog.getByRole('button', { name: 'Save the new password' }).click()
    return dialog
  }
  await guest.goto('/household')
  const dialog = await change('wrong', 'short')
  await expect(dialog.getByText('At least 10 characters.')).toBeVisible()
  await dialog.getByLabel('New password').fill('a new long password')
  await dialog.getByRole('button', { name: 'Save the new password' }).click()
  await expect(dialog.getByRole('alert')).toHaveText('That is not your current password.')
  // The browser itself reports every refused request.
  expect(problems.splice(0).join()).toContain('400')
  for (const size of [PHONE, { width: 1440, height: 900 }]) {
    await guest.setViewportSize(size)
    await inspect(guest, 'change password')
  }
  await dialog.getByLabel('Current password').fill('rappenspalter')
  await dialog.getByRole('button', { name: 'Save the new password' }).click()
  await expect(guest.getByText('Your password is changed. Everywhere else you are logged out.')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  await guest.goto('/bills')
  await expect(guest).toHaveURL('/bills')
  await other.goto('/bills')
  await expect(other).toHaveURL(/\/login/)
  await login(other, 'a new long password')
  await other.context().close()
  // Back to the one everybody knows. The other window ended nothing here.
  await guest.goto('/household')
  await change('a new long password', 'rappenspalter')
  await expect(guest.getByText('Your password is changed. Everywhere else you are logged out.')).toBeVisible()
})
