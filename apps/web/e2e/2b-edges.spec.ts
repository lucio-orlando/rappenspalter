import { expect, settled, test } from './people.ts'

test('only your own rules can be forgotten', async ({ lea, marco }) => {
  const rules = async (page: typeof lea) => ((await (await page.request.get('/api/rules')).json()) as { mine: boolean }[])
  for (const page of [lea, marco]) {
    await page.goto('/household')
    await settled(page)
    const mine = (await rules(page)).filter((r) => r.mine).length
    await expect(page.getByRole('button', { name: /^Forget the rule for/ })).toHaveCount(mine)
  }
  const [a, b] = [await rules(lea), await rules(marco)]
  expect([...a, ...b].some((r) => !r.mine)).toBe(true)
})

test('an emptied amount means as today, not the last number typed', async ({ lea }) => {
  await lea.goto('/what-if')
  const result = lea.getByRole('region', { name: 'What it would mean' })
  await lea.getByRole('button', { name: 'A different salary' }).click()
  await lea.getByLabel('New net pay a month').fill('10')
  await expect(result).toContainText('less than today')
  await lea.getByLabel('New net pay a month').fill('')
  await expect(result).toContainText('same as today')
  await expect(lea.getByText(/^Empty counts as today/)).toBeVisible()
})
