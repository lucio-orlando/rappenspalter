import type { Page } from '@playwright/test'
import { expect, look, test } from './people.ts'

const sections = (page: Page) => page.getByRole('main').getByRole('heading', { level: 2 }).allInnerTexts()
/** Changes what the api answers, for states that only a server has. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const answer = (page: Page, path: string, change: (was: any) => object) => page.route(`**/api/${path}`, async (route) => {
  const response = await route.fetch()
  await route.fulfill({ response, json: change(await response.json()) })
})

test('the household tells apart the money and what is only for one person', async ({ lea }) => {
  await lea.goto('/household')
  const money = lea.getByRole('region', { name: 'Your money' }), own = lea.getByRole('region', { name: 'Only for you' })
  await expect(money.getByRole('link', { name: /^Categories/ })).toBeVisible()
  await expect(money.getByRole('link', { name: /^What the app has learned/ })).toBeVisible()
  await expect(own.getByRole('link', { name: /^Login and security/ })).toBeVisible()
  await expect(own.getByRole('combobox', { name: 'Language' })).toBeVisible()
  await expect(own.getByRole('radio', { name: 'Dark' })).toBeAttached()

  // The long parts open on a click, and the line says what is inside.
  const accounts = money.getByRole('button', { name: /^Accounts.*Household account/ }), levels = money.getByRole('button', { name: /^Who sees what/ })
  await expect(money.getByText('Credit card, yours')).toHaveCount(0)
  await accounts.click()
  await expect(accounts).toHaveAttribute('aria-expanded', 'true')
  await expect(money.getByText('Credit card, yours')).toBeVisible()
  await levels.click()
  await expect(money.getByText('Marco sees nothing.')).toBeVisible()
  await look(lea, 'household, all open')
  await accounts.click()
  await expect(money.getByText('Credit card, yours')).toHaveCount(0)
})

test('security starts with how one logs in, and this browser is the first in the list', async ({ lea }) => {
  await answer(lea, 'auth/me', (me) => ({ ...me, server: true, secondStep: true, backup: { at: new Date().toISOString(), late: false } }))
  await answer(lea, 'auth/safety', (was) => {
    const here = was.sessions.find((s: { here: boolean }) => s.here)
    return { ...was, secondStep: true, codesLeft: 9, sessions: [{ ...here, id: 'other', here: false, device: 'Safari, iPhone', seenDevice: 'Firefox, Windows' }, here] }
  })
  await lea.goto('/safety')
  await expect(lea.getByRole('region', { name: 'How you log in' }).getByRole('button')).toHaveText(['Change password', 'Use another phone', 'Make new recovery codes'])
  expect(await sections(lea)).toEqual(['How you log in', 'Where you are logged in', 'What happened', 'Backups'])
  const devices = lea.getByRole('region', { name: 'Where you are logged in' }).getByRole('listitem')
  await expect(devices).toHaveCount(2)
  await expect(devices.first()).toContainText('(here)')
  // A login that turned up in another browser says so.
  await expect(devices.last()).toContainText('Firefox, Windows')
  await look(lea, 'security on a server')
})

test('a backup that is late comes first', async ({ lea }) => {
  await answer(lea, 'auth/me', (me) => ({ ...me, server: true, backup: { at: '2026-12-01T10:00:00.000Z', late: true } }))
  await lea.goto('/safety')
  await expect(lea.getByText('There has been no good backup for more than a day.')).toBeVisible()
  expect((await sections(lea))[0]).toBe('Backups')
  expect((await sections(lea)).filter((name) => name === 'Backups')).toHaveLength(1)
})
