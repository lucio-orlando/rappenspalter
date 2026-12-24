import type { CategoryDto, TrendDto, TrendsDto } from '../../../packages/core/src/index.js'
import { expect, francs, get, look, PHONE, settled, signIn, test } from './people.ts'

const total = (amounts: number[]) => amounts.reduce((sum, a) => sum + a, 0)

test('trends: from all spending down to one shop', async ({ guest }) => {
  await signIn(guest, 'lea')
  const all = await get<TrendsDto>(guest, 'trends?months=12')
  const names = new Map((await get<CategoryDto[]>(guest, 'categories')).map((c) => [c.id, c.name]))
  await guest.goto('/rows?type=spending')
  await guest.getByRole('navigation', { name: 'Spending' }).getByRole('link', { name: 'Trends' }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Trends')

  // The numbers of a month, with the arrow keys and with the mouse.
  const flow = guest.getByRole('region', { name: 'In and out' })
  const picture = flow.getByRole('slider', { name: 'In and out' })
  const last = all.months.at(-1)!
  await expect(flow).toContainText(`Came in${francs(last.income)}`)
  await picture.focus()
  await guest.keyboard.press('ArrowLeft')
  await expect(flow).toContainText(`Left${francs(all.months.at(-2)!.kept)}`)
  await expect(picture).toHaveAttribute('aria-valuetext', /^October 2026, Came in CHF/)
  const box = (await picture.boundingBox())!
  await guest.mouse.move(box.x + 4, box.y + 60)
  await expect(flow).toContainText(francs(all.months[0]!.income))
  // A click keeps the month, and it leads on.
  await guest.mouse.down()
  await guest.mouse.up()
  await guest.mouse.move(1, 1)
  await expect(flow).toContainText(francs(all.months[0]!.income))
  await expect(flow.getByRole('link', { name: /^See / })).toHaveAttribute('href', `/month/${all.months[0]!.month}`)
  await flow.getByRole('button', { name: 'Show as a table' }).click()
  await expect(flow.getByRole('row')).toHaveCount(all.months.length - all.missing.length + 1)
  await look(guest, 'trends')

  const cards = guest.getByRole('list', { name: 'Category by category' }).getByRole('link')
  const biggest = [...all.categories].sort((a, b) => Math.abs(b.change?.difference ?? 0) - Math.abs(a.change?.difference ?? 0))[0]!
  await expect(cards.first()).toContainText(`${names.get(biggest.categoryId)}`)
  await expect(cards.first()).toContainText(/a month (more|less) than before/)
  await guest.getByText('Largest first').click()
  await expect(cards.first()).toContainText(names.get(all.categories[0]!.categoryId)!)

  // One category: it adds up, goes down to its subcategories, and leads to the rows of a shop.
  const groceries = all.categories.find((c) => names.get(c.categoryId) === 'Groceries')!
  const one = await get<TrendDto>(guest, `trends/${groceries.categoryId}?months=12`)
  await cards.filter({ hasText: 'Groceries' }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toContainText('Groceries')
  await expect(guest.getByText(`${francs(total(one.amounts))} in 12 months`)).toBeVisible()
  await look(guest, 'trends of a category')
  const shops = guest.getByRole('region', { name: 'Where you spent it' })
  const shop = one.shops[0]!
  await expect(shops.getByRole('link').first()).toContainText(`${shop.count} purchase`)
  await shops.getByRole('link').first().click()
  await expect(guest).toHaveURL(/\/rows\?/)
  const rows = await get<{ total: number }>(guest, `transactions${new URL(guest.url()).search}`)
  expect(-rows.total).toBe(total(shop.amounts))
  await expect(guest.getByText(new RegExp(`^${shop.count} rows?,`))).toBeVisible()
  await guest.goBack()
  await guest.getByRole('link', { name: 'All categories' }).click()
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText('Trends')
})

test('the year before is there to compare once there is one, and a longer period', async ({ guest }) => {
  await signIn(guest, 'lea')
  const all = await get<TrendsDto>(guest, 'trends?months=12')
  const id = all.categories.at(1)!.categoryId
  const one = await get<TrendDto>(guest, `trends/${id}?months=12`)
  await guest.route(`**/api/trends/${id}?months=12`, (route) => route.fulfill({ json: { ...one, before: one.amounts.map((a) => a + 12_300) } }))
  await guest.goto(`/trends?category=${id}`)
  const compare = guest.getByRole('button', { name: 'Compare with the year before' })
  await compare.click()
  await expect(compare).toHaveAttribute('aria-pressed', 'true')
  await expect(guest.getByRole('region', { name: 'Month by month' })).toContainText(`Year before${francs(one.amounts.at(-1)! + 12_300)}`)
  await look(guest, 'compared with the year before')
  await guest.getByText('6 months', { exact: true }).click()
  await expect(guest).toHaveURL(/months=6/)
  await expect(guest.getByRole('slider')).toHaveAttribute('aria-valuemax', '6')
})

test('on a phone a tap on the picture of Month shows that month, and leads there', async ({ guest }) => {
  await signIn(guest, 'lea')
  await guest.setViewportSize(PHONE)
  await guest.goto('/month/2026-11')
  await settled(guest)
  const chart = guest.getByRole('region', { name: 'Money left, month by month' })
  // Zero and one more number would be no scale.
  for (const width of [360, PHONE.width]) {
    await guest.setViewportSize({ ...PHONE, width })
    await settled(guest)
    expect(await chart.locator('svg text[text-anchor=end].fill-quiet').count(), `numbers on the scale at ${width}`).toBeGreaterThanOrEqual(3)
  }
  // The picture follows the window a moment later.
  await expect.poll(async () => { const { x, width } = (await chart.getByRole('slider').boundingBox())!; return Math.round(x + width) }).toBe(PHONE.width - 20)
  const box = (await chart.getByRole('slider').boundingBox())!
  await chart.getByRole('slider').click({ position: { x: (box.width / 12) * 10.5, y: 60 } })
  await expect(chart).toContainText('October 2026')
  // The arrow keys belong to the picture while it has the focus.
  await guest.keyboard.press('ArrowLeft')
  await expect(chart).toContainText('September 2026')
  await expect(guest).toHaveURL('/month/2026-11')
  await chart.getByRole('link', { name: 'Open September' }).click()
  await expect(guest).toHaveURL('/month/2026-09')
})

test('nothing imported yet: one sentence and the way there', async ({ guest }) => {
  await signIn(guest, 'noa')
  await guest.goto('/trends')
  await expect(guest.getByText('No finished month yet')).toBeVisible()
  await expect(guest.getByRole('main').getByRole('link', { name: 'Import a file' })).toBeVisible()
})
