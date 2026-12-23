import type { Page } from '@playwright/test'
import { expect, inspect, PHONE, settled, test } from './people.ts'

async function toRating(page: Page) {
  await page.getByRole('button', { name: /Everything is here|Go on without them/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/quick look|Everything is sorted/)
  await inspect(page, 'check-in: review')
  await page.getByRole('button', { name: /^(Next|Later)$/ }).click()
  await expect(page.getByText('1 of 10')).toBeVisible()
}

test('a whole check-in as both, with answers hidden until both have finished', async ({ lea, marco }) => {
  await marco.setViewportSize(PHONE)
  await lea.goto('/')
  await lea.getByRole('link', { name: 'Start the November check-in' }).click()
  await expect(lea.getByRole('navigation')).toHaveCount(0)
  await toRating(lea)
  await inspect(lea, 'check-in: rate')
  const purchase = lea.locator('main p').filter({ hasText: /^[A-Z]/ }).first()
  // A key that is held down answers once.
  for (let i = 0; i < 6; i++) {
    await lea.keyboard.down('1')
    await lea.waitForTimeout(50)
  }
  await lea.keyboard.up('1')
  for (let i = 2; i <= 4; i++) {
    await expect(lea.getByText(`${i} of 10`)).toBeVisible()
    await lea.keyboard.press(i % 2 ? '1' : '3')
  }
  await expect(lea.getByText('5 of 10')).toBeVisible()
  const fifth = await purchase.textContent()
  await settled(lea)

  // Leaving and coming back lands on the same purchase.
  await lea.getByRole('link', { name: 'Save and leave' }).click()
  await lea.getByRole('link', { name: 'Continue the November check-in' }).click()
  await expect(lea.getByText('5 of 10')).toBeVisible()
  expect(await purchase.textContent()).toBe(fifth)
  for (let i = 5; i <= 10; i++) {
    await expect(lea.getByText(`${i} of 10`)).toBeVisible()
    await lea.getByRole('button', { name: /^Yes/ }).click()
  }
  await lea.getByRole('button', { name: 'Finish rating' }).click()
  await expect(lea.getByRole('heading', { name: 'Now it is Marco’s turn.' })).toBeVisible()
  await inspect(lea, 'check-in: waiting')

  // Marco learns that Lea is done, and nothing about her answers.
  const seen = await (await marco.request.get('/api/check-ins/2026-11')).json()
  expect(seen).toMatchObject({ partner: 'rated', results: null, goal: null })
  await marco.goto('/check-in/2026-11')
  await toRating(marco)
  await inspect(marco, 'check-in: rate on a phone')
  const during = await (await marco.request.get('/api/check-ins/2026-11')).json()
  expect(during.results).toBeNull()
  expect(during.purchases.every((p: { score: number | null }) => p.score === null)).toBe(true)
  for (let i = 1; i <= 10; i++) {
    await expect(marco.getByText(`${i} of 10`)).toBeVisible()
    await marco.getByRole('button', { name: /^Yes/ }).click()
  }
  await marco.getByRole('button', { name: 'Finish rating' }).click()
  await expect(marco.getByRole('heading', { name: 'You agree on 8 of 10.' })).toBeVisible()
  await inspect(marco, 'check-in: results')

  // Lea was waiting and sees the results without doing anything.
  await expect(lea.getByRole('heading', { name: 'You agree on 8 of 10.' })).toBeVisible({ timeout: 12_000 })
  await lea.getByRole('button', { name: 'Pick one goal' }).click()
  await expect(lea.getByRole('heading', { name: 'One thing for next month' })).toBeVisible()
  await inspect(lea, 'check-in: goal')
  await lea.getByLabel('Something of your own').fill('Cook on Sundays')
  await lea.getByRole('button', { name: 'Make this our goal' }).click()
  await expect(lea.getByRole('heading', { name: 'November is done.' })).toBeVisible()
  await inspect(lea, 'check-in: done')

  await marco.getByRole('button', { name: 'Pick one goal' }).click()
  await marco.reload()
  await expect(marco.getByText('Lea picked this goal')).toBeVisible()
  await marco.getByRole('button', { name: 'Good, let’s do that' }).click()
  await expect(marco.getByText('Your goal: Cook on Sundays.')).toBeVisible()

  // Now the month is closed, and the private totals are in.
  await marco.getByRole('link', { name: 'Back to your month' }).click()
  await expect(marco.getByText(/Private spending is in the totals/)).toBeVisible()
})
