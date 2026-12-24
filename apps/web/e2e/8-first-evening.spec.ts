import { expect, headers, inspect, PHONE, sample, signIn, test } from './people.ts'

test('two people with nothing yet: first file, first month, first shop taught, all on a phone', async ({ guest }) => {
  await signIn(guest, 'noa')
  await guest.setViewportSize(PHONE)
  await guest.goto('/')
  await guest.getByRole('link', { name: 'Import a file' }).click()
  await guest.getByTestId('files').setInputFiles(sample('household-account.camt053.xml'))
  await guest.getByLabel(/name/i).fill('Our account')
  await guest.getByText('Bank account', { exact: true }).click()
  await inspect(guest, 'the first account')
  await guest.getByRole('button', { name: /^(Add|Create|Save)/ }).first().click()
  await guest.getByRole('button', { name: /^Import \d+/ }).click()
  await expect(guest.getByText(/imported\./)).toBeVisible()
  await inspect(guest, 'the first import')
  await guest.getByRole('link', { name: 'Review', exact: true }).click()
  const shop = await guest.getByRole('heading', { level: 2 }).first().textContent()
  await guest.getByRole('radio').first().click()
  await guest.getByRole('button', { name: /^Accept / }).click()
  await expect(guest.getByRole('heading', { level: 2, name: shop!, exact: true })).toHaveCount(0)
  await guest.getByRole('link', { name: 'Month', exact: true }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toContainText(/CHF\s\S+/)
  await inspect(guest, 'the first month')

  // The later files need this household as it was, with nothing in it.
  const get = async (path: string) => (await (await guest.request.get(`/api/${path}`)).json()) as { id: string }[]
  for (const what of ['rules', 'imports', 'accounts']) {
    for (const { id } of await get(what)) expect((await guest.request.delete(`/api/${what}/${id}`, { headers })).ok(), what).toBe(true)
  }
  expect(((await (await guest.request.get('/api/months')).json()) as { months: unknown[] }).months).toEqual([])
})
