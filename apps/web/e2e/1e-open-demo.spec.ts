import { expect, inspect, PHONE, test } from './people.ts'

test('the demo on the internet says whose copy it is, and how long it stays', async ({ guest }) => {
  await guest.route('**/api/auth/options', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), openDemo: true } })
  })
  await guest.goto('/login')
  await expect(guest.getByText('This copy is yours alone')).toBeVisible()
  await expect(guest.getByText('do not import files of your own')).toBeVisible()
  for (const size of [PHONE, { width: 1440, height: 900 }]) {
    await guest.setViewportSize(size)
    await inspect(guest, 'open demo')
  }
  await guest.unroute('**/api/auth/options')
  await guest.reload()
  await expect(guest.getByRole('button', { name: /Lea/ })).toBeVisible()
  await expect(guest.getByText('This copy is yours alone')).toHaveCount(0)
})
