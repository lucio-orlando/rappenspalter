import type { Page } from '@playwright/test'
import * as de from '../src/strings/de.ts'
import * as es from '../src/strings/es.ts'
import * as fr from '../src/strings/fr.ts'
import * as it from '../src/strings/it.ts'
import { expect, inspect, layout, settled, signIn, test } from './people.ts'

const headers = { 'x-rappen': '1' }
interface Category { id: string; key: string; name: string; hidden: boolean }
const get = async <T>(page: Page, path: string) => (await (await page.request.get(`/api/${path}`)).json()) as T
const open = async (page: Page) => (await get<{ rows: number }>(page, 'transactions/sort-again')).rows

/** Shops in this many categories, and how often each was visited. */
const SHOPS: [text: string, times: number][] = [
  ['SHELL SEON', 9], ['QUALIPET SUHR', 8], ['STARBUCKS BERN', 7], ['HOTEL IBIS CHUR', 6], ['AMAVITA AARAU', 5], ['IKEA SPREITENBACH', 4], ['PATHE SPREITENBACH', 3], ['COIFFEUR LOCKE AARAU', 2], ['OCHSNER SPORT BADEN', 1],
]
const HIDDEN = ['car', 'pets', 'restaurants', 'travel', 'health', 'household', 'leisure', 'personal-care', 'shopping']

async function show(page: Page, hidden: boolean) {
  for (const c of await get<Category[]>(page, 'categories')) {
    if (HIDDEN.includes(c.key) && c.hidden !== hidden) expect((await page.request.put(`/api/categories/${c.id}/hidden`, { data: { hidden }, headers })).status()).toBe(204)
  }
}
/** While its category is hidden a row stays unsorted. Afterwards it is like one from before the app knew the shop. */
async function fromBefore(page: Page, shops: typeof SHOPS, day: string, owner = 'both') {
  await show(page, true)
  try {
    const accounts = await get<{ id: string; kind: string; owner: string }[]>(page, 'accounts')
    const entries = shops.flatMap(([text, times], i) => Array.from({ length: times }, (_, n) => `<Ntry><Amt Ccy="CHF">${i + 11}.${n + 10}</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>${day}</Dt></BookgDt><AddtlNtryInf>${text}</AddtlNtryInf></Ntry>`))
    const xml = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.08"><BkToCstmrStmt><Stmt><Id>1</Id>${entries.join('')}</Stmt></BkToCstmrStmt></Document>`
    const answer = await page.request.post('/api/imports', {
      headers,
      multipart: { plan: JSON.stringify([{ accountId: accounts.find((a) => a.kind === 'BANK' && a.owner === owner)!.id, mapping: null }]), files: { name: 'before.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) } },
    })
    const { files } = (await answer.json()) as { files: { status: string; batchId: string }[] }
    expect(files.map((f) => f.status)).toEqual(['ready'])
    return () => page.request.delete(`/api/imports/${files[0]!.batchId}`, { headers })
  } finally {
    await show(page, false)
  }
}
/** Everybody pays alone for their pets, until the end of the test. */
async function petsAlone(page: Page) {
  const { eachOwn } = await get<{ eachOwn: string[] }>(page, 'shared-costs')
  const pets = (await get<Category[]>(page, 'categories')).find((c) => c.key === 'pets')!.id
  const alone = async (ids: string[]) => expect((await page.request.put('/api/shared-costs/each-own', { data: { ids }, headers })).status()).toBe(204)
  await alone([...eachOwn, pets])
  return () => alone(eachOwn)
}
const line = (page: Page) => page.getByText(/^The app knows more shops now\./)
const look = (page: Page) => page.getByRole('button', { name: 'See where' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Where they would go' })

let takeAway: (() => Promise<unknown>)[] = []
test.beforeEach(() => { takeAway = [] })
test.afterEach(async ({ browser }) => {
  const page = await (await browser.newContext()).newPage()
  await signIn(page, 'lea')
  await page.request.put('/api/auth/language', { data: { language: 'en' }, headers })
  for (const undo of takeAway) await undo()
  await page.context().close()
})

test('nobody with nothing to sort again hears of it', async ({ guest, lea }) => {
  await signIn(guest, 'noa')
  expect([await open(guest), await open(lea)]).toEqual([0, 0])
  for (const page of [guest, lea]) {
    for (const path of ['/categories', '/review']) {
      await page.goto(path)
      await settled(page)
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
      await expect(line(page)).toHaveCount(0)
    }
  }
})

test('on Categories: a look at where they go first, then all at once, and back', async ({ lea }) => {
  takeAway.push(await fromBefore(lea, SHOPS, '2026-11-14'))
  await lea.goto('/categories')
  await expect(line(lea)).toHaveText('The app knows more shops now. 45 rows can go to a better place.')
  await inspect(lea, 'the line on Categories')
  await look(lea).click()
  await expect(dialog(lea)).toContainText('They have no category yet. What one of you chose stays.')
  const places = dialog(lea).getByRole('listitem')
  await expect(places).toHaveCount(6)
  await expect(places.first()).toHaveText(/^Car and motorbike: Fuel 99 rows$/)
  await dialog(lea).getByRole('button', { name: '3 more categories' }).click()
  await expect(places).toHaveCount(9)
  await expect(places.last()).toContainText('Shopping')
  for (const [width, height] of [[360, 740], [1440, 900]] as const) {
    await lea.setViewportSize({ width, height })
    await inspect(lea, `where they go at ${width}`)
    await expect(dialog(lea).getByRole('button', { name: 'Sort them' })).toBeInViewport({ ratio: 1 })
  }
  // Looking changes nothing.
  await lea.keyboard.press('Escape')
  await expect(look(lea)).toBeFocused()
  expect(await open(lea)).toBe(45)

  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Sort them' }).click()
  await expect(lea.getByText('The rows are sorted.')).toBeVisible()
  await expect(dialog(lea)).toHaveCount(0)
  await expect(line(lea)).toHaveCount(0)
  await expect(lea.getByRole('heading', { level: 1 })).toBeFocused()
  expect(await open(lea)).toBe(0)
  await lea.getByRole('button', { name: 'Undo' }).click()
  await expect(line(lea)).toContainText('45 rows')
  expect(await open(lea)).toBe(45)
})

test('"Not now" is remembered here, for this person, until there is more to do', async ({ lea, marco }) => {
  takeAway.push(await fromBefore(lea, SHOPS.slice(0, 2), '2026-11-15'))
  await lea.goto('/review')
  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Not now' }).click()
  await expect(dialog(lea)).toHaveCount(0)
  await expect(line(lea)).toHaveCount(0)
  for (const path of ['/categories', '/review']) {
    await lea.goto(path)
    await settled(lea)
    await expect(line(lea)).toHaveCount(0)
  }
  expect(await open(lea)).toBe(17)
  // The rows are on the joint account, and he has not said anything.
  await marco.goto('/categories')
  await expect(line(marco)).toContainText('17 rows')
  takeAway.push(await fromBefore(lea, [['STARBUCKS BERN', 1]], '2026-11-16'))
  await lea.goto('/categories')
  await expect(line(lea)).toContainText('18 rows')
})

test('nothing of it stays on this device after leaving', async ({ lea }) => {
  takeAway.push(await fromBefore(lea, SHOPS.slice(0, 2), '2026-11-15'))
  await lea.goto('/categories')
  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Not now' }).click()
  await expect(line(lea)).toHaveCount(0)
  const kept = () => lea.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('sort-again')))
  expect(await kept()).toHaveLength(1)
  await lea.goto('/household')
  await lea.getByRole('button', { name: 'Log out' }).click()
  await expect(lea).toHaveURL(/login/)
  await expect.poll(kept).toEqual([])
  // To take the rows away again.
  await signIn(lea, 'lea')
})

test('"Not now" does not count for rows that are no longer there', async ({ lea }) => {
  const away = await fromBefore(lea, SHOPS.slice(0, 2), '2026-11-15')
  takeAway.push(away)
  await lea.goto('/categories')
  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Not now' }).click()
  await expect(line(lea)).toHaveCount(0)
  // Sorted or gone some other way, and then a few new ones: fewer than back then, but nobody has said anything about them.
  await away()
  await lea.goto('/review')
  await settled(lea)
  await expect(line(lea)).toHaveCount(0)
  takeAway.push(await fromBefore(lea, [['STARBUCKS BERN', 3]], '2026-11-16'))
  await lea.goto('/categories')
  await expect(line(lea)).toContainText('3 rows')
})

test('the window says when it changes what is counted between the two', async ({ lea }) => {
  const note = dialog(lea).getByText('This also changes what is counted between you.')
  takeAway.push(await fromBefore(lea, SHOPS.slice(0, 2), '2026-11-15'))
  await lea.goto('/categories')
  await look(lea).click()
  await expect(dialog(lea).getByRole('button', { name: 'Sort them' })).toBeVisible()
  // On the joint account it does not.
  await expect(note).toHaveCount(0)
  await lea.keyboard.press('Escape')

  takeAway.push(await fromBefore(lea, [['QUALIPET SUHR', 2]], '2026-11-17', 'me'), await petsAlone(lea))
  await lea.goto('/categories')
  await look(lea).click()
  for (const [width, height] of [[360, 740], [1440, 900]] as const) {
    await lea.setViewportSize({ width, height })
    await expect(note).toBeInViewport({ ratio: 1 })
    await inspect(lea, `what changes between the two at ${width}`)
  }
  await expect(dialog(lea).getByRole('button', { name: 'Sort them' })).toHaveAccessibleDescription('This also changes what is counted between you.')
})

test('no result of an experiment while rows wait that would change it: first they are sorted', async ({ lea, marco }) => {
  // The demo has an experiment with restaurants that is over, and one that did not work.
  await lea.goto('/savings')
  const story = lea.getByRole('article').filter({ hasText: 'It worked.' }).first()
  const name = (await story.getAttribute('aria-label'))!
  const first = 'Some rows could go to a better category.'
  await expect(lea.getByText(first)).toHaveCount(0)
  const { experiments } = await get<{ experiments: { title: string; result: { points: { month: string; phase: string }[] } }[] }>(lea, 'savings')
  const month = experiments.find((e) => e.title === name)!.result.points.find((p) => p.phase === 'run')!.month
  takeAway.push(await fromBefore(lea, SHOPS, `${month}-15`))
  // Put off here before, and still there when it is needed.
  await lea.goto('/review')
  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Not now' }).click()
  await expect(line(lea)).toHaveCount(0)

  for (const page of [lea, marco]) {
    await page.goto('/savings')
    const waiting = page.getByRole('article', { name })
    await expect(waiting).toContainText(first)
    await expect(waiting).not.toContainText('It worked.')
    await expect(waiting).not.toContainText('Really saved')
    await page.goto(`/year/${month.slice(0, 4)}`)
    await expect(page.getByRole('region', { name: 'What you saved' })).toContainText(first)
  }
  for (const path of ['/savings', `/year/${month.slice(0, 4)}`]) {
    await lea.goto(path)
    await expect(lea.getByText(first).first()).toBeVisible()
    for (const [width, height] of [[360, 740], [1440, 900]] as const) {
      await lea.setViewportSize({ width, height })
      await inspect(lea, `${path} while rows wait at ${width}`)
    }
  }
  await lea.getByRole('link', { name: 'Go to Review' }).click()
  await look(lea).click()
  await dialog(lea).getByRole('button', { name: 'Sort them' }).click()
  await expect(lea.getByText('The rows are sorted.')).toBeVisible()
  await lea.goto('/savings')
  await expect(lea.getByRole('article', { name })).toBeVisible()
  await expect(lea.getByText(first)).toHaveCount(0)
})

test('the window names the categories with a limit or an experiment that rows would leave', async ({ lea }) => {
  takeAway.push(await fromBefore(lea, SHOPS.slice(0, 2), '2026-11-15'))
  const all = await get<Category[]>(lea, 'categories')
  // Earlier specs rename categories.
  const left = ['transport', 'leisure'].map((key) => all.find((c) => c.key === key)!)
  const leaves = left.map((c) => c.id)
  await lea.route('**/api/transactions/sort-again', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    await route.fulfill({ json: { ...((await (await route.fetch()).json()) as object), leaves, changesBetween: true } })
  })
  await lea.goto('/categories')
  await look(lea).click()
  const note = `Rows leave ${left[0]!.name} and ${left[1]!.name}, where you have a limit or a running experiment.`
  for (const [width, height] of [[360, 740], [1440, 900]] as const) {
    await lea.setViewportSize({ width, height })
    await expect(dialog(lea).getByText(note)).toBeInViewport({ ratio: 1 })
    await inspect(lea, `what rows would leave at ${width}`)
  }
  await expect(dialog(lea).getByRole('button', { name: 'Sort them' })).toHaveAccessibleDescription(`${note} This also changes what is counted between you.`)
})

test('in Review the questions it answers are gone, and the number is not asked for after every answer', async ({ lea }) => {
  // Nobody knows the last one, so there is always a question left, whatever the specs before this one answered.
  takeAway.push(await fromBefore(lea, [...SHOPS.slice(0, 3), ['WERKHOF THALHEIM', 1]], '2026-11-17'))
  let asked = 0
  lea.on('request', (request) => { if (request.method() === 'GET' && request.url().endsWith('/transactions/sort-again')) asked++ })
  await lea.goto('/review')
  await expect(line(lea)).toContainText('24 rows')
  await settled(lea)
  const progress = lea.getByRole('progressbar')
  const total = Number(await progress.getAttribute('aria-valuemax'))
  const atOpening = asked
  const heading = lea.getByRole('heading', { level: 2 })
  await expect(heading).toHaveText('Shell')
  // Put off, and then sorted with the others.
  await lea.getByRole('button', { name: 'Later', exact: true }).click()
  await expect(heading).toHaveText('Qualipet')
  // An answer of their own comes first, and stays.
  await lea.getByRole('button', { name: /^Accept / }).click()
  await expect(heading).toHaveText('Starbucks')
  await settled(lea)
  expect(asked).toBe(atOpening)

  await look(lea).click()
  await expect(dialog(lea).getByRole('listitem')).toHaveCount(2)
  await dialog(lea).getByRole('button', { name: 'Sort them' }).click()
  await expect(lea.getByText('The rows are sorted.')).toBeVisible()
  await expect(line(lea)).toHaveCount(0)
  await expect(heading).toBeVisible()
  await expect(heading).not.toHaveText('Starbucks')
  await expect(progress).toHaveAttribute('aria-valuemax', String(total - 16))
  await lea.getByRole('button', { name: 'Undo' }).last().click()
  await expect(line(lea)).toContainText('16 rows')
  await expect(progress).toHaveAttribute('aria-valuemax', String(total))
  // The answer from before can still be taken back.
  await lea.keyboard.press('u')
  await expect(heading).toHaveText('Qualipet')
})

test('it fits in every language', async ({ lea }) => {
  test.setTimeout(120_000)
  takeAway.push(await fromBefore(lea, SHOPS, '2026-11-18', 'me'), await petsAlone(lea))
  const found: string[] = []
  for (const [language, { t }] of Object.entries({ de, it, es, fr })) {
    await lea.request.put('/api/auth/language', { data: { language }, headers })
    for (const path of ['/categories', '/review']) {
      await lea.goto(path)
      await expect(lea.getByText(t.sortAgain.line(45))).toBeVisible()
      for (const inside of [false, true]) {
        if (inside) {
          await lea.getByRole('button', { name: t.sortAgain.look }).click()
          await lea.getByRole('button', { name: t.sortAgain.more(3) }).click()
          await expect(lea.getByText(t.sortAgain.between)).toBeInViewport({ ratio: 1 })
        }
        for (const [width, height] of [[360, 740], [768, 1024], [1440, 900]] as const) {
          await lea.setViewportSize({ width, height })
          for (const problem of await layout(lea)) found.push(`${language} ${path} ${inside ? 'window' : 'line'} at ${width}: ${problem}`)
        }
      }
    }
  }
  expect(found).toEqual([])
})
