// pnpm screens [name …]: every screen at five sizes, light and dark, into .data/screens, to look at.
// pnpm screens --readme: the few in the README, into docs/screens.
import { mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { buildAll } from './build.mjs'
import { freePort, HOST, root } from './lib.mjs'
import { startTestStack } from './stack.mjs'

const { chromium } = createRequire(path.join(root, 'apps/web/package.json'))('@playwright/test')
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
/** Each is one window, not the whole page: file, width, height, colours. */
const README = {
  overview: [['overview', 1440, 1130, 'light'], ['overview-dark', 1440, 1130, 'dark'], ['link-preview', 1280, 640, 'light'], ['phone', 390, 844, 'light']],
  review: [['review', 1024, 768, 'light']],
  trends: [['trends', 1024, 960, 'light']],
  'check-in-3-rate': [['check-in', 1024, 768, 'light']],
}
const forReadme = process.argv.includes('--readme')
const out = process.env.RAPPEN_SCREENS_DIR ?? path.join(root, forReadme ? 'docs/screens' : '.data/screens')
const SIZES = [[360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]]

if (!process.argv.includes('--no-build')) buildAll()
const webPort = await freePort(4720)
const stack = await startTestStack({ name: 'rappen_screens', apiPort: await freePort(4730), webPort })
const fresh = await startTestStack({ name: 'rappen_screens_fresh', apiPort: await freePort(4732), webPort: await freePort(4722), empty: true })
const browser = await chromium.launch()
const problems = []
try {
  if (only.length === 0) rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const person = async (name, at = webPort) => {
    const context = await browser.newContext({ baseURL: `http://${HOST}:${at}`, reducedMotion: 'reduce', locale: 'en-CH' })
    const page = await context.newPage()
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()))
    page.on('pageerror', (e) => problems.push(e.message))
    if (name) await context.request.post('/api/auth/demo', { data: { email: `${name}@example.com` }, headers: { 'x-rappen': '1' } })
    return page
  }
  const settle = async (page) => {
    await page.waitForLoadState('networkidle')
    await page.waitForFunction(() => !document.querySelector('.animate-breathe'))
    await page.evaluate(() => document.fonts.ready)
  }
  /** Colours and charts follow a new size or theme some frames later, more slowly on a busy computer. */
  const drawn = (page) =>
    page.evaluate(async () => {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
      await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null)))
      await new Promise(requestAnimationFrame)
    })
  const shot = async (page, name, { full = true } = {}) => {
    if (forReadme) {
      for (const [file, width, height, colorScheme] of README[name] ?? []) {
        await page.setViewportSize({ width, height })
        await page.emulateMedia({ colorScheme })
        await settle(page)
        await drawn(page)
        await page.screenshot({ path: path.join(out, `${file}.png`) })
      }
      return
    }
    if (only.length && !only.some((o) => name.startsWith(o))) return
    for (const [width, height] of SIZES) {
      for (const colorScheme of ['light', 'dark']) {
        await page.setViewportSize({ width, height })
        await page.emulateMedia({ colorScheme })
        await settle(page)
        await drawn(page)
        // As tall as its content, so the bar at the bottom of a phone is where it belongs.
        if (full) {
          const tall = await page.evaluate(() => document.documentElement.scrollHeight)
          await page.setViewportSize({ width, height: Math.max(height, tall) })
          await drawn(page)
        }
        const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        if (wide > 0) problems.push(`${name} at ${width}: ${wide}px wider than the screen`)
        await page.screenshot({ path: path.join(out, `${name}-${width}-${colorScheme}.png`), })
      }
    }
  }
  const open = async (page, url) => {
    await page.goto(url)
    await settle(page)
  }
  const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' })

  // An installation nobody has used yet.
  const anna = await person(null, fresh.webPort)
  const next = () => button(anna, 'Next').click()
  await open(anna, '/')
  await shot(anna, 'setup-1-you')
  await anna.getByLabel('Your first name').fill('Anna')
  await anna.getByLabel('Email').fill('anna@example.com')
  await anna.getByLabel('Password', { exact: true }).fill('a long password')
  await next()
  await shot(anna, 'setup-2-partner')
  await anna.getByLabel('Their first name').fill('Ben')
  await next()
  await anna.getByLabel('Name', { exact: true }).waitFor()
  await shot(anna, 'setup-3-accounts-first')
  for (const [name, kind, owner] of [['Our account', 'BANK', 'Both of us'], ['My credit card', 'CARD', 'Only me']]) {
    await anna.getByLabel('Name', { exact: true }).fill(name)
    await anna.getByText(kind === 'CARD' ? 'Credit card' : 'Bank account', { exact: true }).click()
    await anna.getByText(owner, { exact: true }).click()
    await button(anna, 'Add account').click()
    await button(anna, `Remove ${name}`).waitFor()
    if (kind === 'BANK') await button(anna, 'Add another account').click()
  }
  await shot(anna, 'setup-3-accounts')
  await next()
  await anna.getByText('What Ben can see').waitFor()
  await shot(anna, 'setup-4-settings')
  await next()
  await anna.getByText('Your first bank file').waitFor()
  await shot(anna, 'setup-5-import')
  await button(anna, 'Do this later').click()
  await anna.getByLabel('Net salary, Anna').fill('5400')
  await shot(anna, 'setup-6-salary')
  await next()
  await button(anna, 'Make a code for Ben').click()
  await anna.getByTestId('code').waitFor()
  await shot(anna, 'setup-7-ready')
  await button(anna, 'Ben is here now').click()
  await anna.getByLabel('Code').waitFor()
  await shot(anna, 'setup-8-join')

  const guest = await person(null)
  await open(guest, '/login')
  await shot(guest, 'login')

  const lea = await person('lea')
  await open(lea, '/')
  await shot(lea, 'overview')
  await open(lea, '/year/2026')
  await shot(lea, 'year')
  for (const language of ['de', 'it', 'es', 'fr', 'en']) {
    await lea.context().request.put('/api/auth/language', { data: { language }, headers: { 'x-rappen': '1' } })
    await open(lea, '/')
    await lea.waitForFunction((now) => document.documentElement.lang.startsWith(now), language)
    if (language !== 'en') await shot(lea, `overview-${language}`)
  }
  await open(lea, '/rows?month=2026-11&category=')
  await shot(lea, 'rows')
  await button(lea, /^Coop /).first().click()
  await shot(lea, 'row-dialog', { full: false })
  await button(lea, /^Category:/).click()
  await shot(lea, 'category-picker', { full: false })
  await lea.getByRole('combobox').fill('fuel')
  await shot(lea, 'category-picker-search', { full: false })
  await open(lea, '/savings')
  await shot(lea, 'savings')
  await open(lea, '/bills')
  await shot(lea, 'bills')
  await button(lea, /^Write the letter/).first().click()
  await shot(lea, 'letter-dialog', { full: false })
  await lea.keyboard.press('Escape')
  await button(lea, 'Add a contract').click()
  await shot(lea, 'contract-dialog', { full: false })
  await open(lea, '/rows?type=spending')
  await button(lea, 'More filters').click()
  await shot(lea, 'spending')
  await open(lea, '/shared-costs')
  await shot(lea, 'shared-costs')
  await button(lea, /(^I paid)|(paid me$)/).click()
  await shot(lea, 'shared-costs-settle', { full: false })
  await lea.keyboard.press('Escape')
  await button(lea, 'Change how you share').click()
  await shot(lea, 'shared-costs-change', { full: false })
  await lea.keyboard.press('Escape')
  await open(lea, '/tags')
  await shot(lea, 'tags')
  await open(lea, '/trends')
  await shot(lea, 'trends')
  await lea.getByRole('button', { name: /stayed the same$/ }).click()
  await lea.getByRole('list', { name: 'Category by category' }).getByRole('link', { name: /^Groceries/ }).click()
  await lea.getByRole('heading', { level: 1, name: /Groceries/ }).waitFor()
  await shot(lea, 'trends-category')
  await open(lea, '/tags')
  await lea.getByRole('link', { name: /Weekend in the mountains/ }).click()
  await lea.getByRole('heading', { level: 1, name: 'Weekend in the mountains' }).waitFor()
  await shot(lea, 'tag')
  await button(lea, 'Add spending').click()
  await lea.getByLabel('First day').fill('2026-07-01')
  await lea.getByLabel('Last day').fill('2026-07-20')
  await lea.getByRole('checkbox').first().waitFor()
  await shot(lea, 'tag-add-spending', { full: false })
  await open(lea, '/ahead')
  await lea.getByLabel('Net salary, Lea').fill('3860')
  await lea.getByLabel('Net salary, Marco').fill('5120')
  await lea.getByLabel('In your accounts today').fill('24000')
  await shot(lea, 'ahead')
  await open(lea, '/goals')
  await shot(lea, 'goals')
  await button(lea, 'Add a savings goal').click()
  await shot(lea, 'goal-dialog', { full: false })
  await open(lea, '/what-if')
  await shot(lea, 'what-if-start')
  await button(lea, 'A different salary').click()
  await lea.getByLabel('New net pay a month').fill('4150')
  await button(lea, 'Add a change').click()
  await button(lea, 'Something every month').click()
  await lea.getByLabel('What is it?').fill('Day care on Fridays')
  await lea.getByLabel('Amount', { exact: true }).fill('240')
  await lea.getByLabel('In your accounts today').fill('8000')
  await lea.getByLabel('Name').fill('Marco works 80 %')
  await shot(lea, 'what-if')
  await open(lea, '/household')
  await shot(lea, 'household')
  await open(lea, '/safety')
  await shot(lea, 'safety')
  await open(lea, '/categories')
  await shot(lea, 'categories')
  await open(lea, '/learned')
  await shot(lea, 'learned')
  await open(lea, '/import')
  await shot(lea, 'import')
  await lea.getByTestId('files').setInputFiles(['household-account-overlap.camt053.xml', 'lea-account.csv', 'lea-visa.csv'].map((f) => path.join(stack.samples, f)))
  await button(lea, /^Import \d+/).waitFor()
  await shot(lea, 'import-preview')
  const marco = await person('marco')
  await open(marco, '/import')
  await marco.getByTestId('files').setInputFiles(path.join(stack.samples, 'marco-account.csv'))
  await button(marco, 'Marco’s account').click()
  await button(marco, 'Yes, this is right').waitFor()
  await shot(marco, 'import-columns')
  await button(marco, 'Something is wrong').click()
  await shot(marco, 'import-columns-questions')
  await button(lea, /^Import \d+/).click()
  await lea.getByText('imported.').waitFor()
  await shot(lea, 'import-done')

  await open(lea, '/review')
  await shot(lea, 'review')
  await button(lea, 'Split').click()
  await shot(lea, 'review-split', { full: false })
  await lea.keyboard.press('Escape')

  await open(lea, '/check-in/2026-11')
  await shot(lea, 'check-in-1-import')
  await button(lea, /Everything is here|Go on without them/).click()
  await button(lea, 'Sort them now').waitFor()
  await shot(lea, 'check-in-2-review')
  await button(lea, 'Later').click()
  await lea.getByText('1 of 10').waitFor()
  await shot(lea, 'check-in-3-rate')
  for (let i = 0; i < 10; i++) await lea.keyboard.press(['1', '2', '1', '3', '1'][i % 5])
  await button(lea, 'Finish rating').waitFor()
  await shot(lea, 'check-in-3-rated')
  await button(lea, 'Finish rating').click()
  await button(lea, 'Pick one goal').waitFor()
  await shot(lea, 'check-in-4-results')
  await button(lea, 'Pick one goal').click()
  await lea.getByLabel('Something of your own').waitFor()
  await shot(lea, 'check-in-5-goal')
  await lea.getByLabel('Something of your own').fill('Cook on Sundays')
  await button(lea, 'Make this our goal').click()
  await lea.getByText('November is done.').waitFor()
  await shot(lea, 'check-in-6-done')

  await open(lea, '/review')
  for (let i = 0; i < 40; i++) {
    if (await lea.getByText('All sorted.').isVisible()) break
    const none = button(lea, 'None of these')
    if (await none.isVisible()) await none.click()
    else {
      if (await button(lea, 'Pick a category').isVisible()) await lea.keyboard.press('1')
      await lea.keyboard.press('Enter')
    }
    await lea.waitForTimeout(60)
  }
  await lea.getByText(/ in \d+ (second|minute)/).waitFor()
  await shot(lea, 'review-end')
  await open(lea, '/')
  await shot(lea, 'overview-after')
} finally {
  await browser.close()
  stack.stop()
  fresh.stop()
}
if (problems.length) {
  console.error([...new Set(problems)].join('\n'))
  process.exitCode = 1
}
