import { expect, settled, test } from './people.ts'

test('only your own rules can be forgotten', async ({ lea, marco }) => {
  const rules = async (page: typeof lea) => ((await (await page.request.get('/api/rules')).json()) as { mine: boolean; merchantName: string }[])
  for (const page of [lea, marco]) {
    for (const rule of await rules(page)) {
      await page.goto('/learned')
      await settled(page)
      await page.getByRole('searchbox').fill(rule.merchantName)
      await page.getByRole('button', { name: rule.merchantName }).first().click()
      await expect(page.getByRole('dialog').getByRole('button', { name: 'Forget' }), rule.merchantName).toHaveCount(rule.mine ? 1 : 0)
    }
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
