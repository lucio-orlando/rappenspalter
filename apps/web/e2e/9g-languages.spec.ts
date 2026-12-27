import type { Page } from '@playwright/test'
import * as de from '../src/strings/de.ts'
import * as es from '../src/strings/es.ts'
import * as fr from '../src/strings/fr.ts'
import * as it from '../src/strings/it.ts'
import { expect, headers, inspect, layout, settled, signIn, test } from './people.ts'

const WORDS = { de, it, es, fr }
const SIZES = [[360, 740], [768, 1024], [1024, 768], [1440, 900], [512, 384]] as const
const SCREENS = ['/', '/year/2026', '/rows', '/trends', '/tags', '/shared-costs', '/review', '/savings', '/bills', '/ahead', '/goals', '/what-if', '/import', '/household', '/safety', '/categories', '/learned', '/check-in/2026-11']
const speak = async (page: Page, language: string) => expect((await page.request.put('/api/auth/language', { data: { language }, headers })).status()).toBe(204)
async function everySize(page: Page, where: string) {
  const found: string[] = []
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    for (const problem of await layout(page)) found.push(`${where} at ${width}: ${problem}`)
  }
  return found
}

// The other tests read English.
test.afterEach(async ({ browser }) => {
  const context = await browser.newContext()
  const page = await context.newPage()
  for (const who of ['lea', 'marco', 'maxi']) {
    await signIn(page, who)
    await speak(page, 'en')
  }
  await context.close()
})

test('one person chooses German, the other keeps English', async ({ lea, marco, guest }) => {
  await lea.goto('/household')
  await expect(lea.locator('html')).toHaveAttribute('lang', 'en-CH')
  await lea.getByRole('combobox', { name: 'Language' }).selectOption('de')
  await expect(lea.getByRole('heading', { level: 2, name: 'Nur für dich' })).toBeVisible()
  await expect(lea.locator('html')).toHaveAttribute('lang', 'de-CH')
  await expect(lea.getByRole('combobox', { name: 'Sprache' })).toHaveValue('de')
  await lea.goto('/categories')
  await expect(lea.getByRole('main')).toContainText('Lebensmittel')
  await expect(lea.getByRole('main')).not.toContainText('Groceries')
  await lea.goto('/rows')
  const waiting = lea.waitForEvent('download')
  await lea.getByRole('link', { name: de.t.rows.save }).click()
  const heading = await (await (await waiting).createReadStream()).toArray()
  expect(Buffer.concat(heading).toString().split('\n')[0]).toContain('Kategorie')

  // The account remembers it, not only this browser.
  await signIn(guest, 'lea')
  await guest.goto('/household')
  await expect(guest.getByRole('combobox', { name: 'Sprache' })).toHaveValue('de')

  await marco.goto('/categories')
  await expect(marco.locator('html')).toHaveAttribute('lang', 'en-CH')
  await expect(marco.getByRole('main')).toContainText('Groceries')
  await expect(marco.getByRole('main')).not.toContainText('Lebensmittel')
})

test('a language picked before the login moves to the account', async ({ guest, marco }) => {
  await guest.goto('/login')
  await guest.getByRole('combobox', { name: 'Language' }).selectOption('fr')
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(fr.t.login.title)
  await inspect(guest, 'login in French')
  await guest.getByRole('button', { name: fr.t.login.as('Marco') }).click()
  await expect(guest.getByRole('navigation').getByText(fr.t.nav.bills).first()).toBeVisible()
  await marco.goto('/household')
  await expect(marco.getByRole('combobox', { name: 'Langue' })).toHaveValue('fr')

  // Without picking anything, the account decides and not the browser of the person before.
  await signIn(guest, 'lea')
  await guest.goto('/household')
  await expect(guest.getByRole('combobox', { name: 'Language' })).toHaveValue('en')
})

for (const [language, { t }] of Object.entries(WORDS)) {
  for (const who of ['lea', 'maxi']) {
    test(`every screen fits in ${language} for ${who}`, async ({ guest }) => {
      test.setTimeout(120_000)
      await signIn(guest, who)
      await speak(guest, language)
      const found: string[] = []
      for (const path of SCREENS) {
        await guest.goto(path)
        await expect(guest.locator('html')).toHaveAttribute('lang', new RegExp(`^${language}`))
        // What is folded must fit as well.
        if (path === '/household') for (const name of [t.household.accounts, t.household.privacy]) await guest.getByRole('main').getByRole('button', { name }).click()
        found.push(...(await everySize(guest, path)))
      }
      if (who === 'lea') {
        for (const step of ['accounts', 'settings', 'import', 'salary', 'ready']) {
          await guest.request.put('/api/setup/step', { data: { step }, headers })
          await guest.goto('/setup')
          found.push(...(await everySize(guest, `setup ${step}`)))
        }
        await guest.request.put('/api/setup/step', { data: { step: null }, headers })
      } else {
        await guest.goto('/rows')
        await guest.getByRole('button', { name: /Donau/ }).first().click()
        found.push(...(await everySize(guest, 'row dialog')))
        await guest.goto('/tags')
        await guest.getByRole('link', { name: /^Familienferien/ }).click()
        await guest.getByRole('button', { name: t.tags.add }).waitFor()
        found.push(...(await everySize(guest, 'tag')))
        await guest.getByRole('button', { name: t.tags.add }).click()
        await guest.getByLabel(t.tags.period.from).fill('2026-01-01')
        await guest.getByLabel(t.tags.period.to).fill('2026-11-30')
        await guest.getByRole('checkbox').first().waitFor()
        found.push(...(await everySize(guest, 'add spending')))
        // The demo of this person has no limit, so the button says to set one. The window lists the longest names.
        await guest.goto('/month/2026-11')
        await guest.getByRole('button', { name: t.limits.set }).click()
        found.push(...(await everySize(guest, 'limits')))
        // A month that is close to one limit and over the others, with the largest amounts.
        await guest.keyboard.press('Escape')
        const { breakdown, ...rest } = (await (await guest.request.get('/api/overview/2026-11')).json()) as { breakdown: { categoryId: string; amount: number }[] }
        const limits = breakdown.filter((b) => b.amount > 0).map((b, i) => ({ categoryId: b.categoryId, spent: b.amount, limit: i % 2 ? 100 : b.amount + 100, state: i % 2 ? 'over' : 'tight' }))
        await guest.route('**/api/overview/2026-11', (route) => route.fulfill({ json: { ...rest, breakdown, limits } }))
        await guest.goto('/month/2026-11')
        await expect(guest.getByRole('list', { name: t.limits.title }).getByRole('listitem')).toHaveCount(limits.length)
        found.push(...(await everySize(guest, 'month close to limits')))
        await guest.unroute('**/api/overview/2026-11')
        await guest.goto('/bills')
        await guest.getByRole('button', { name: new RegExp(`^${t.bills.letter}`) }).click()
        found.push(...(await everySize(guest, 'letter')))
        await guest.goto('/what-if')
        await guest.getByRole('button', { name: t.whatIf.salary }).click()
        found.push(...(await everySize(guest, 'what if with a change')))
      }
      expect(found).toEqual([])
      await settled(guest)
    })
  }
}

test('the end of a check-in fits in every language, with the longest names of months', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'maxi')
  const data = await (await guest.request.get('/api/check-ins/2026-10')).json()
  await guest.route('**/api/check-ins/*', (route) => route.fulfill({ json: { ...data, month: route.request().url().slice(-7), step: 'done' } }))
  const found: string[] = []
  for (const [language, { t }] of Object.entries(WORDS)) {
    await speak(guest, language)
    for (const month of ['2026-02', '2026-09', '2026-11', '2026-12']) {
      await guest.goto(`/check-in/${month}`)
      await expect(guest.getByRole('heading', { level: 1 })).toHaveText(t.checkIn.doneTitle(month))
      found.push(...(await everySize(guest, `${language} ${month}`)))
    }
  }
  expect(found).toEqual([])
})
