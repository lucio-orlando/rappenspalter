import type { Page } from '@playwright/test'
import type { SharedCostsDto } from '../../../packages/core/src/index.js'
import { expect, inspect, layout, PHONE, settled, signIn, test } from './people.ts'

const headers = { 'x-rappen': '1' }
const get = async (page: Page, path: string) => (await page.request.get(`/api/${path}`)).json()
const costs = async (page: Page) => (await get(page, 'shared-costs')) as SharedCostsDto
const francs = (rappen: number) => `CHF ${Math.round(Math.abs(rappen) / 100).toLocaleString('en-US').replaceAll(',', '’')}`
const look = async (page: Page, where: string) => {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [{ width: 360, height: 740 }, PHONE, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}
/** The later specs use the same household: what the two chose and settled is put back. */
async function keep(page: Page) {
  const before = await costs(page)
  return async () => {
    await page.request.delete('/api/shared-costs/rule', { headers })
    expect((await page.request.put('/api/shared-costs/rule', { data: { way: before.rule!.way, from: before.since, eachOwn: before.eachOwn }, headers })).status()).toBe(204)
    for (const { amount, byMe, date } of [...before.settled].reverse()) await page.request.post('/api/shared-costs/settled', { data: { amount, byMe, date }, headers })
  }
}
const sentence = (page: Page) => page.getByTestId('between')
/** As the screen says it, from the side of the one looking. */
const says = async (page: Page, partner: string) => {
  const { balance } = await costs(page)
  expect(Math.abs(balance), 'the demo has something between the two').toBeGreaterThan(100)
  await expect(sentence(page)).toContainText(balance > 0 ? `${partner} owes you` : `You owe ${partner}`)
  await expect(sentence(page)).toContainText(francs(balance))
  return balance
}
const off = (page: Page) => page.request.delete('/api/shared-costs/rule', { headers })
const choose = (page: Page) => page.getByRole('button', { name: 'Choose how to share' })
const change = (page: Page) => page.getByRole('button', { name: 'Change how you share' })
const section = (page: Page, name: string) => page.getByRole('region', { name })

test('it starts with a choice', async ({ lea }) => {
  const back = await keep(lea)
  try {
    await off(lea)
    await lea.goto('/rows?type=spending')
    await lea.getByRole('navigation', { name: 'Spending' }).getByRole('link', { name: 'Between you' }).click()
    await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Between you')
    await expect(lea.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Spending' })).toHaveAttribute('aria-current', 'page')
    await expect(lea.getByRole('button', { name: 'Settled' })).toHaveCount(0)
    await look(lea, 'sharing is off')

    await choose(lea).click()
    const dialog = lea.getByRole('dialog', { name: 'How do you want to share?' })
    await expect(dialog.getByRole('radio', { name: 'Half each' })).toBeChecked()
    await expect(dialog.getByLabel('From which day')).toHaveValue('2026-11-01')
    // The categories come folded.
    await expect(dialog.getByRole('checkbox')).toHaveCount(0)
    const fold = dialog.getByRole('button', { name: /^Everyone pays for themselves/ })
    await expect(fold).toHaveText('Everyone pays for themselves: nothing')
    await fold.click()
    await expect(dialog.getByRole('checkbox', { name: 'Income' })).toHaveCount(0)
    await dialog.getByRole('checkbox', { name: 'Shopping' }).check()
    await expect(fold).toHaveText('Everyone pays for themselves: 1 category')
    await look(lea, 'the first choice')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    // The first choice has a way back too.
    await expect(sentence(lea)).toBeVisible()
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(choose(lea)).toBeVisible()
    await choose(lea).click()
    await fold.click()
    await dialog.getByRole('checkbox', { name: 'Shopping' }).check()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()

    await expect(sentence(lea)).toBeVisible()
    await expect(section(lea, 'How you share')).toContainText('Half each, from 1 November 2026.')
    await expect(section(lea, 'Everyone pays for themselves')).toContainText('Shopping')
    const paid = section(lea, 'What each of you paid for both')
    const november = paid.getByRole('table', { name: 'November 2026' })
    await expect(november.getByRole('row', { name: /^You/ })).toContainText('CHF')
    await expect(november.getByRole('row', { name: /^Marco/ })).toContainText('CHF')
    await expect(november.getByRole('row', { name: /^Joint account/ })).toContainText('CHF')
    await expect(lea.getByText('Private rows are not in it')).toBeVisible()
    await look(lea, 'sharing is on')

    // The categories have a window of their own, and the ways stay as they are.
    await lea.getByRole('button', { name: 'Change what everyone pays for themselves' }).click()
    const own = lea.getByRole('dialog', { name: 'Everyone pays for themselves' })
    await own.getByRole('checkbox', { name: 'Shopping' }).uncheck()
    await own.getByRole('button', { name: 'Save' }).click()
    await expect(own).toBeHidden()
    await expect(section(lea, 'Everyone pays for themselves')).toContainText('Nothing. Everything you both spend is counted.')
    expect((await costs(lea)).rule!.from).toBe('2026-11-01')
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(section(lea, 'Everyone pays for themselves')).toContainText('Shopping')

    // A change starts this month, and says so when it counts again what is already shared.
    await change(lea).click()
    const again = lea.getByRole('dialog', { name: 'Change how you share' })
    await expect(again.getByLabel('From which day')).toHaveValue('2026-12-01')
    await expect(again.getByRole('checkbox')).toHaveCount(0)
    await expect(again.getByText('counted again')).toHaveCount(0)
    await again.getByLabel('From which day').fill('2026-10-01')
    await expect(again.getByText('From 1 October 2026 on, everything is counted again this way.')).toBeVisible()
    await again.getByLabel('From which day').fill('2027-01-01')
    await expect(again.getByText('Pick a day up to today.')).toBeVisible()
    await expect(again.getByRole('button', { name: 'Save' })).toBeDisabled()
    await again.getByLabel('From which day').fill('2026-10-01')
    await look(lea, 'a change of the way')
    await again.getByRole('button', { name: 'Save' }).click()
    await expect(again).toBeHidden()
    await expect(section(lea, 'How you share')).toContainText('Half each, from 1 October 2026.')
  } finally {
    await back()
  }
})

test('the sentence is the other way round for Marco', async ({ lea, marco }) => {
  await lea.goto('/shared-costs')
  const balance = await says(lea, 'Marco')
  await marco.goto('/shared-costs')
  expect(await says(marco, 'Lea')).toBe(-balance)
  for (const page of [lea, marco]) {
    await page.setViewportSize(PHONE)
    expect(await layout(page)).toEqual([])
  }
})

test('settling brings it to zero, and Undo back', async ({ lea }) => {
  const back = await keep(lea)
  try {
    await lea.goto('/shared-costs')
    const balance = await says(lea, 'Marco')
    const { today } = await get(lea, 'auth/me')
    await lea.getByRole('button', { name: 'Settled', exact: true }).click()
    const dialog = lea.getByRole('dialog', { name: 'Settled' })
    const amount = dialog.getByLabel(balance > 0 ? 'What Marco paid you' : 'What you paid Marco')
    await expect(amount).toHaveValue((Math.abs(balance) / 100).toFixed(2))
    await expect(dialog.getByLabel('On which day')).toHaveValue(today)
    await amount.fill('a lot')
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
    await amount.fill((Math.abs(balance) / 100).toFixed(2))
    await look(lea, 'settling')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(sentence(lea)).toHaveText('You are even')
    await expect(lea.getByRole('button', { name: 'Settled', exact: true })).toHaveCount(0)
    await look(lea, 'even')
    await lea.getByRole('button', { name: 'Undo' }).click()
    await says(lea, 'Marco')

    // What was settled before can be taken away again, with the same way back.
    const list = section(lea, 'Settled so far').getByRole('listitem')
    await expect(list).toHaveCount(1)
    await list.getByRole('button', { name: /^Remove the CHF\s[\d’.]+ settled on / }).click()
    await expect(section(lea, 'Settled so far')).toHaveCount(0)
    expect((await costs(lea)).balance).not.toBe(balance)
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(list).toHaveCount(1)
    await says(lea, 'Marco')
  } finally {
    await back()
  }
})

test('a purchase only for the other changes the sum', async ({ lea, marco }) => {
  const before = await costs(lea)
  const rows = (await get(lea, 'transactions?month=2026-11&type=spending')).rows as { id: string; amount: number; owner: string; paidFor: string | null; merchantName: string; type: string; splits: unknown[]; visibility: string }[]
  const mine = rows.find((r) => r.owner === 'me' && r.amount < -2000 && !r.paidFor && r.type === 'normal' && r.visibility === 'SHARED' && r.splits.length === 1)!
  const open = async () => {
    await lea.goto(`/rows?month=2026-11&q=${encodeURIComponent(mine.merchantName)}`)
    await lea.locator(`[data-amount="${mine.amount}"]`).first().click()
    return lea.getByRole('dialog', { name: mine.merchantName })
  }
  // Half of it moves. The sum is rounded once at the end, so it may be a Rappen off.
  const half = -mine.amount / 2
  const movedBy = async (by: number) => Math.abs((await costs(lea)).balance - before.balance - by) <= 1
  try {
    const dialog = await open()
    const who = dialog.getByRole('group', { name: 'Who is it for?' })
    await expect(who.getByRole('radio', { name: 'For both' })).toBeChecked()
    await look(lea, 'who a row was for')
    await who.getByRole('radio', { name: 'Only for Marco' }).check()
    await expect(dialog).toBeHidden()
    expect(await movedBy(half)).toBe(true)
    await lea.goto('/shared-costs')
    await says(lea, 'Marco')
    const again = await open()
    await expect(again.getByRole('radio', { name: 'Only for Marco' })).toBeChecked()
    await again.getByRole('radio', { name: 'Only for me' }).check()
    await expect(again).toBeHidden()
    expect(await movedBy(-half)).toBe(true)
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect.poll(() => movedBy(half)).toBe(true)

    // Until somebody picks, the category says it.
    await lea.request.post('/api/transactions/paid-for', { data: { ids: [mine.id], paidFor: null }, headers })
    const { categoryId } = mine.splits[0] as { categoryId: string }
    const { parentId } = ((await get(lea, 'categories')) as unknown as { id: string; parentId: string | null }[]).find((c) => c.id === categoryId)!
    await lea.request.put('/api/shared-costs/each-own', { data: { ids: [parentId ?? categoryId] }, headers })
    await expect((await open()).getByRole('radio', { name: 'Only for me' })).toBeChecked()
    await lea.request.put('/api/shared-costs/each-own', { data: { ids: before.eachOwn }, headers })

    // Marco reads the same row from the other side.
    await lea.request.post('/api/transactions/paid-for', { data: { ids: [mine.id], paidFor: null }, headers })
    const theirs = async (page: Page) => {
      await page.goto(`/rows?month=2026-11&q=${encodeURIComponent(mine.merchantName)}`)
      await page.locator(`[data-amount="${mine.amount}"]`).first().click()
      return page.getByRole('dialog', { name: mine.merchantName })
    }
    await (await theirs(marco)).getByRole('radio', { name: 'Only for me' }).check()
    await expect(marco.getByRole('dialog')).toBeHidden()
    expect(await movedBy(half)).toBe(true)
    await expect((await theirs(lea)).getByRole('radio', { name: 'Only for Marco' })).toBeChecked()
    await expect((await theirs(marco)).getByRole('radio', { name: 'Only for me' })).toBeChecked()

    // The joint account is paid by both, whatever it was for.
    const joint = rows.find((r) => r.owner === 'both' && r.type === 'normal') as unknown as typeof mine
    await lea.goto(`/rows?month=2026-11&q=${encodeURIComponent(joint.merchantName)}`)
    await lea.locator(`[data-amount="${joint.amount}"]`).first().click()
    await expect(lea.getByRole('dialog').getByText('From the bank')).toBeVisible()
    await expect(lea.getByRole('group', { name: 'Who is it for?' })).toHaveCount(0)
  } finally {
    await lea.request.post('/api/transactions/paid-for', { data: { ids: [mine.id], paidFor: null }, headers })
    await lea.request.put('/api/shared-costs/each-own', { data: { ids: before.eachOwn }, headers })
  }
})

test('by salary needs both salaries', async ({ lea }) => {
  const back = await keep(lea)
  const forecast = await get(lea, 'forecast')
  const salaries = (leas: number | null, marcos: number | null) =>
    lea.request.put('/api/forecast', { data: { people: forecast.people.map((p: { id: string; name: string }) => ({ id: p.id, salary: p.name === 'Lea' ? leas : marcos, payments: 12 })), otherIncome: null, spending: forecast.spending, balance: forecast.balance }, headers })
  try {
    await salaries(600_000, null)
    await lea.goto('/shared-costs')
    await change(lea).click()
    const dialog = lea.getByRole('dialog', { name: 'Change how you share' })
    await expect(dialog.getByRole('radio', { name: 'By salary' })).toBeDisabled()
    await expect(dialog.getByText('For this, both salaries have to be entered under Ahead.')).toBeVisible()
    await look(lea, 'by salary without a salary')
    await dialog.getByRole('link', { name: 'Enter salaries' }).click()
    await expect(lea).toHaveURL(/\/ahead$/)

    await salaries(600_000, 400_000)
    await lea.goto('/shared-costs')
    await change(lea).click()
    await expect(dialog.getByText('You 60 %, Marco 40 %, from the salaries under Ahead.')).toBeVisible()
    await dialog.getByRole('radio', { name: 'By salary' }).check()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await expect(section(lea, 'How you share')).toContainText('By salary from 1 December 2026: you 60 %, Marco 40 %.')
    await expect(section(lea, 'How you share')).toContainText(/Counted since 1\s\w+\s2026\./)

    // Without a salary it cannot be chosen again, and nothing else is picked for them.
    await salaries(600_000, null)
    await lea.reload()
    await change(lea).click()
    await expect(dialog.getByRole('radio', { name: 'Half each' })).not.toBeChecked()
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled()
    await dialog.getByRole('radio', { name: 'Half each' }).check()
    await expect(dialog.getByRole('button', { name: 'Save' })).toBeEnabled()
  } finally {
    await lea.request.put('/api/forecast', { data: forecast, headers })
    await back()
  }
})

/** The changes of the way that the page sends. */
const writes = (page: Page) => {
  const sent: string[] = []
  page.on('request', (r) => r.method() === 'PUT' && r.url().endsWith('/api/shared-costs/rule') && sent.push(r.postData()!))
  return sent
}
const saveUnchanged = async (page: Page) => {
  await change(page).click()
  const dialog = page.getByRole('dialog', { name: 'Change how you share' })
  await expect(dialog.getByText('With Save, your share')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
}

test('saving an unchanged window writes nothing', async ({ lea }) => {
  const back = await keep(lea)
  try {
    const sent = writes(lea)
    await lea.goto('/shared-costs')
    const before = await costs(lea)
    await saveUnchanged(lea)
    expect(sent).toEqual([])
    expect(await costs(lea)).toEqual(before)
    await expect(section(lea, 'How you share')).toContainText('Half each, from 1 September 2026.')
  } finally {
    await back()
  }
})

test('a raise is announced, and applied by saving', async ({ lea, marco }) => {
  const back = await keep(lea)
  const forecast = await get(lea, 'forecast')
  const salaries = (leas: number, marcos: number) =>
    lea.request.put('/api/forecast', { data: { people: forecast.people.map((p: { id: string; name: string }) => ({ id: p.id, salary: p.name === 'Lea' ? leas : marcos, payments: 12 })), otherIncome: null, spending: forecast.spending, balance: forecast.balance }, headers })
  try {
    await salaries(600_000, 400_000)
    const { today } = await get(lea, 'auth/me')
    const first = `${today.slice(0, 7)}-01`
    expect((await lea.request.put('/api/shared-costs/rule', { data: { way: 'salary', from: first }, headers })).status()).toBe(204)
    const sent = writes(lea)
    await lea.goto('/shared-costs')
    const before = await costs(lea)
    await saveUnchanged(lea)
    expect(sent).toEqual([])
    expect(await costs(lea)).toEqual(before)

    await salaries(600_000, 200_000)
    await lea.reload()
    await change(lea).click()
    const dialog = lea.getByRole('dialog', { name: 'Change how you share' })
    await expect(dialog.getByText('With Save, your share goes from 60 % to 75 %, from 1 December 2026 on.')).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Save' })).toHaveAccessibleDescription(/^With Save, your share goes from 60 % to 75 %/)
    // Of an earlier day only the new share is known.
    await dialog.getByLabel('From which day').fill('2026-11-01')
    await expect(dialog.getByText('With Save, your share is 75 % from 1 November 2026 on.')).toBeVisible()
    await dialog.getByLabel('From which day').fill(first)
    await marco.goto('/shared-costs')
    await change(marco).click()
    await expect(marco.getByText('With Save, your share goes from 40 % to 25 %, from 1 December 2026 on.')).toBeVisible()
    await look(lea, 'a raise before it is applied')
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await expect(section(lea, 'How you share')).toContainText('By salary from 1 December 2026: you 75 %, Marco 25 %.')
    expect(sent).toHaveLength(1)
  } finally {
    await lea.request.put('/api/forecast', { data: forecast, headers })
    await back()
  }
})

test('a way that began later in this month keeps its day', async ({ lea }) => {
  const back = await keep(lea)
  try {
    const { today } = await get(lea, 'auth/me')
    expect(today.slice(8), 'the clock of the tests is past the first of the month').not.toBe('01')
    expect((await lea.request.put('/api/shared-costs/rule', { data: { way: 'half', from: today }, headers })).status()).toBe(204)
    const sent = writes(lea)
    await lea.goto('/shared-costs')
    const before = await costs(lea)
    await change(lea).click()
    const dialog = lea.getByRole('dialog', { name: 'Change how you share' })
    await expect(dialog.getByLabel('From which day')).toHaveValue(today)
    // Nothing would be written, so nothing is said to be counted again.
    await expect(dialog.getByText('counted again')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    expect(sent).toEqual([])
    expect((await costs(lea)).rule).toEqual(before.rule)
  } finally {
    await back()
  }
})

test('stopping asks first', async ({ lea }) => {
  const back = await keep(lea)
  try {
    await lea.goto('/shared-costs')
    await says(lea, 'Marco')
    const stop = lea.getByRole('button', { name: 'Stop sharing costs' })
    await stop.click()
    const ask = lea.getByRole('dialog', { name: 'Stop sharing costs?' })
    await expect(ask).toContainText('what was settled')
    await expect(ask).toContainText('Your rows stay')
    await look(lea, 'before stopping')
    await ask.getByRole('button', { name: 'Cancel' }).click()
    await says(lea, 'Marco')
    await stop.click()
    await ask.getByRole('button', { name: 'Stop sharing', exact: true }).click()
    await expect(choose(lea)).toBeVisible()
    await expect(lea.getByText('You no longer share costs.')).toBeVisible()
    await expect(lea.getByRole('button', { name: 'Undo' })).toHaveCount(0)
    // Off, so a row does not ask who it was for.
    await lea.goto('/rows?month=2026-11')
    await lea.getByRole('button', { name: /^Coop / }).first().click()
    await settled(lea)
    await expect(lea.getByRole('dialog').getByText('From the bank')).toBeVisible()
    await expect(lea.getByRole('group', { name: 'Who is it for?' })).toHaveCount(0)
  } finally {
    await back()
  }
})

test('more than six months are folded, and long names fit', async ({ guest }) => {
  await signIn(guest, 'maxi')
  await guest.goto('/shared-costs')
  await expect(sentence(guest)).toContainText('You owe Bartholomäus-Ferdinand')
  const paid = section(guest, 'What each of you paid for both')
  await expect(paid.getByRole('table')).toHaveCount(6)
  await paid.getByRole('button', { name: 'Show all 8' }).click()
  await expect(paid.getByRole('table')).toHaveCount(8)
  await paid.getByRole('button', { name: 'Show fewer' }).click()
  await expect(paid.getByRole('table')).toHaveCount(6)
  await look(guest, 'sharing with long names')
})

test('the window for settling says when the sum has changed meanwhile', async ({ lea, marco, problems }) => {
  const back = await keep(lea)
  try {
    await lea.goto('/shared-costs')
    await lea.getByRole('button', { name: 'Settled', exact: true }).click()
    const dialog = lea.getByRole('dialog', { name: 'Settled' })
    const said = dialog.getByText('What is between you has changed since this window opened.')
    await expect(said).toHaveCount(0)
    const { today } = await get(marco, 'auth/me')
    expect((await marco.request.post('/api/shared-costs/settled', { data: { amount: 1000, byMe: true, date: today }, headers })).ok()).toBe(true)
    // Something else is refused, so the numbers are asked for again.
    await lea.route('**/api/shared-costs/settled', (route) => route.fulfill({ status: 400, json: { code: 'invalid' } }))
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(said).toBeVisible()
    expect(problems.splice(0).join()).toContain('400')
    await lea.setViewportSize({ width: 360, height: 740 })
    expect(await layout(lea)).toEqual([])
  } finally {
    await back()
  }
})

test('the same payment is not noted twice: the window then shows what is left', async ({ lea, marco, problems }) => {
  const back = await keep(lea)
  try {
    const { today } = await get(marco, 'auth/me')
    const note = (amount: number, balance: number) => marco.request.post('/api/shared-costs/settled', { data: { amount, byMe: balance < 0, date: today, balance }, headers })
    const dialog = lea.getByRole('dialog', { name: 'Settled' })
    const save = dialog.getByRole('button', { name: 'Save' })
    const amount = dialog.getByRole('textbox').first()
    await lea.goto('/shared-costs')
    await lea.getByRole('button', { name: 'Settled', exact: true }).click()
    const { balance, settled: before } = await costs(lea)
    const owed = Math.abs(balance)
    expect((await note(1000, (await costs(marco)).balance)).ok()).toBe(true)
    await save.click()
    await expect(dialog.getByText('has changed since this window opened. This is the new amount.')).toBeVisible()
    await expect(lea.getByText('Nothing was noted.')).toBeVisible()
    await expect(amount).toHaveValue(((owed - 1000) / 100).toFixed(2))
    expect((await costs(lea)).settled).toHaveLength(before.length + 1)
    await look(lea, 'settling when the sum has changed')
    // Now all of it, by both at once: one counts.
    expect((await note(owed - 1000, (await costs(marco)).balance)).ok()).toBe(true)
    await save.click()
    await expect(dialog.getByText('You are even now.')).toBeVisible()
    await expect(amount).toHaveValue('')
    await expect(save).toBeDisabled()
    const after = await costs(lea)
    expect([after.balance, after.settled.length]).toEqual([0, before.length + 2])
    expect(problems.splice(0).join()).toContain('409')
  } finally {
    await back()
  }
})

test('Undo of the first choice leaves alone what the other entered since', async ({ lea, marco, problems }) => {
  const back = await keep(lea)
  try {
    await off(lea)
    await lea.goto('/shared-costs')
    await choose(lea).click()
    await lea.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
    await expect(lea.getByText('Saved.')).toBeVisible()
    const { today } = await get(marco, 'auth/me')
    expect((await marco.request.post('/api/shared-costs/settled', { data: { amount: 1000, byMe: true, date: today }, headers })).ok()).toBe(true)
    await lea.getByRole('button', { name: 'Undo' }).click()
    await expect(lea.getByText('It is too late to undo this')).toBeVisible()
    expect(await costs(lea)).toMatchObject({ rule: { way: 'half' }, settled: [{ amount: 1000 }] })
    expect(problems.splice(0).join()).toContain('409')
  } finally {
    await back()
  }
})

test('who a row was for, with the keyboard, when it is refused, and from before the first day', async ({ lea, problems }) => {
  type Row = { id: string; amount: number; owner: string; paidFor: string | null; merchantName: string; type: string; visibility: string; splits: unknown[] }
  const pick = async (month: string) => ((await get(lea, `transactions?month=${month}&type=spending`)).rows as Row[]).find((r) => r.owner === 'me' && r.amount < -2000 && !r.paidFor && r.type === 'normal' && r.visibility === 'SHARED' && r.splits.length === 1)!
  const open = async (month: string, row: Row) => {
    await lea.goto(`/rows?month=${month}&q=${encodeURIComponent(row.merchantName)}`)
    await lea.locator(`[data-amount="${row.amount}"]`).first().click()
    return lea.getByRole('dialog', { name: row.merchantName })
  }
  const now = async (row: Row) => (await get(lea, `transactions/${row.id}`)).paidFor as string | null
  const mine = await pick('2026-11')
  const save = lea.getByRole('dialog').getByRole('button', { name: 'Save' })
  try {
    let dialog = await open('2026-11', mine)
    // The arrows pass by "Only for me" on the way, so nothing is saved until they say so.
    await dialog.getByRole('radio', { name: 'For both' }).focus()
    await lea.keyboard.press('ArrowDown')
    await expect(dialog.getByRole('radio', { name: 'Only for me' })).toBeChecked()
    await lea.keyboard.press('ArrowDown')
    await expect(dialog.getByRole('radio', { name: 'Only for Marco' })).toBeChecked()
    await inspect(lea, 'who a row was for, with the arrows')
    expect(await now(mine)).toBeNull()
    await save.click()
    await expect(dialog).toBeHidden()
    expect(await now(mine)).toBe('partner')

    dialog = await open('2026-11', mine)
    await lea.route('**/api/transactions/paid-for', (route) => route.fulfill({ status: 500, json: { code: 'unexpected' } }))
    await dialog.getByRole('radio', { name: 'Only for me' }).click()
    await expect(lea.getByText('Something broke on our side.')).toBeVisible()
    expect(problems.splice(0).join()).toContain('500')
    await expect(dialog.getByRole('radio', { name: 'Only for Marco' })).toBeChecked()
    await expect(dialog.getByRole('radio', { name: 'Only for me' })).toBeEnabled()
  } finally {
    await lea.request.post('/api/transactions/paid-for', { data: { ids: [mine.id], paidFor: null }, headers })
  }
  expect((await costs(lea)).since! > '2026-08-31').toBe(true)
  const dialog = await open('2026-08', await pick('2026-08'))
  await expect(dialog.getByText('From the bank')).toBeVisible()
  await settled(lea)
  await expect(dialog.getByRole('group', { name: 'Who is it for?' })).toHaveCount(0)
})
