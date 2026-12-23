import { expect, inspect, PHONE, settled, signIn, test } from './people.ts'

const SCREENS = ['/', '/month/2026-09', '/rows?month=2026-11', '/rows?q=nothinglikethis', '/import', '/review', '/savings', '/bills', '/ahead', '/what-if', '/household', '/check-in/2026-11']
const LOOKS = [
  { name: 'desktop light', size: { width: 1440, height: 900 }, colorScheme: 'light' },
  { name: 'desktop dark', size: { width: 1440, height: 900 }, colorScheme: 'dark' },
  { name: 'tablet light', size: { width: 768, height: 1024 }, colorScheme: 'light' },
  { name: 'phone light', size: PHONE, colorScheme: 'light' },
  { name: 'phone dark', size: PHONE, colorScheme: 'dark' },
] as const

for (const { name, size, colorScheme } of LOOKS) {
  test(`every screen is accessible and fits: ${name}`, async ({ lea, guest }) => {
    for (const page of [lea, guest]) {
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme })
    }
    await guest.goto('/login')
    await inspect(guest, 'login')
    for (const url of SCREENS) {
      await lea.goto(url)
      await inspect(lea, url)
    }
  })
}

test('logging in with a password, and a clear answer when it is wrong', async ({ guest, problems }) => {
  await guest.goto('/bills')
  await expect(guest).toHaveURL('/login')
  await guest.getByLabel('Email').fill('lea@example.com')
  await guest.getByLabel('Password').fill('wrong')
  await guest.getByRole('button', { name: 'Log in' }).click()
  await expect(guest.getByRole('alert')).toHaveText('That email and password do not match. Check both and try again.')
  // The browser itself reports every refused request.
  expect(problems.splice(0).join()).toContain('401')
  await guest.getByLabel('Password').fill('rappenspalter')
  await guest.getByRole('button', { name: 'Log in' }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toContainText('You kept')
  await guest.goto('/household')
  await guest.getByRole('button', { name: 'Log out' }).click()
  await expect(guest).toHaveURL('/login')
  await guest.goto('/')
  await expect(guest).toHaveURL('/login')
})

for (const [size, width] of [['a small phone', 360], ['a desktop', 1440]] as const) {
  test(`logging out is in sight on every screen, on ${size}`, async ({ guest }) => {
    await signIn(guest, 'lea')
    await guest.setViewportSize({ width, height: 800 })
    for (const path of ['/', '/review', '/savings', '/bills', '/ahead', '/what-if', '/import', '/household']) {
      await guest.goto(path)
      await expect(guest.getByRole('banner').getByRole('button', { name: 'Log out' })).toBeInViewport({ ratio: 1 })
    }
    await guest.getByRole('button', { name: 'Log out' }).click()
    await expect(guest).toHaveURL(/login/)
    await guest.goto('/bills')
    await expect(guest).toHaveURL(/login/)
  })
}

test('the overview tells the month and moves by keyboard', async ({ lea }) => {
  await lea.goto('/')
  await expect(lea).toHaveURL('/month/2026-11')
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText(/You kept CHF\s1’\d{3} in November, CHF\s\d+ more than usual\./)
  await expect(lea.getByText('This may not include hidden spending.')).toBeVisible()
  await settled(lea)
  await lea.keyboard.press('ArrowLeft')
  await expect(lea).toHaveURL('/month/2026-10')
  await lea.keyboard.press('ArrowRight')
  await expect(lea).toHaveURL('/month/2026-11')
  await lea.getByRole('link', { name: /Shopping CHF \d+ less/ }).click()
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Shopping in November 2026')
})

test('the chosen look stays', async ({ lea }) => {
  await lea.goto('/household')
  await lea.getByText('Dark', { exact: true }).click()
  await lea.reload()
  await expect(lea.locator('html')).toHaveAttribute('data-theme', 'dark')
})

test('nothing jumps while a screen loads', async ({ lea }) => {
  for (const size of [PHONE, { width: 1440, height: 900 }]) {
    await lea.setViewportSize(size)
    for (const url of ['/month/2026-11', '/savings', '/bills', '/ahead', '/what-if', '/review']) {
      await lea.goto(url)
      await settled(lea)
      const shift = await lea.evaluate(
        () =>
          new Promise<number>((resolve) => {
            let total = 0
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[]) total += entry.value
            }).observe({ type: 'layout-shift', buffered: true })
            setTimeout(() => resolve(total), 200)
          }),
      )
      expect(shift, `${url} at ${size.width}`).toBeLessThan(0.1)
    }
  }
})
