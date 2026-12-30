import AxeBuilder from '@axe-core/playwright'
import { test as base, expect } from '@playwright/test'
import { readdirSync } from 'node:fs'
import type { Server } from 'node:http'

/** The documentation, see site/build.mjs. It needs neither the api nor a login. */
const PORT = 4745
const test = base.extend<object, { files: string[] }>({
  files: [async ({ browserName: _ }, use) => {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore plain JavaScript
    const { build, serve } = await import('../../../site/build.mjs')
    const folder: string = build()
    const server: Server = await serve(folder, PORT)
    await use(readdirSync(folder).filter((file) => file.endsWith('.html')))
    server.close()
  }, { scope: 'worker' }],
})
test.use({ baseURL: `http://127.0.0.1:${PORT}` })

for (const [width, colorScheme] of [[360, 'light'], [1440, 'dark']] as const) {
  test(`every page fits, loads and can be read by everybody, ${width} wide and ${colorScheme}`, async ({ page, files }) => {
    test.slow()
    const problems: string[] = []
    page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(`${page.url()} ${message.text()}`))
    page.on('pageerror', (error) => problems.push(`${page.url()} ${error}`))
    await page.setViewportSize({ width, height: 900 })
    await page.addInitScript((theme) => localStorage.setItem('theme', theme), colorScheme)
    for (const file of files) {
      await page.goto(`/${file}`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${file} is too wide`).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      problems.push(...violations.map((v) => `${file} ${v.id} ${v.nodes[0]?.html}`))
    }
    expect(problems).toEqual([])
  })
}

for (const [asked, name, address] of [
  ['how do I reset my password?', 'I forgot my password', /help\.html#i-forgot-my-password$/],
  ['RAPPEN_PORT', 'RAPPEN_PORT', /configuration\.html#row-rappen_port$/],
  ['hacked', 'After a break-in', /break-in\.html$/],
  ['move to a new computer', 'How do I move to another computer or a server?', /help\.html#how-do-i-move/],
  ['delete everything', 'How do I delete everything?', /help\.html#how-do-i-delete-everything$/],
  ['too-many-attempts', 'too-many-attempts', /api\.html#row-too-many-attempts$/],
] as const) {
  test(`the search knows what "${asked}" is about`, async ({ page, files: _ }) => {
    await page.goto('/')
    await page.keyboard.press('/')
    await page.keyboard.type(asked)
    await expect(page.locator('#found li').first()).toContainText(name)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(address)
    await expect(page.getByRole('dialog')).toBeHidden()
  })
}

test('a long list shows only what somebody looks for', async ({ page, files: _ }) => {
  await page.goto('/configuration.html')
  await page.getByLabel('Find a setting on this page').fill('smtp')
  await expect(page.locator('#row-smtp_url')).toBeVisible()
  await expect(page.locator('#row-rappen_port')).toBeHidden()
  await expect(page.getByRole('heading', { name: 'On a server' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'With Docker on your computer' })).toBeHidden()
  await page.getByLabel('Find a setting on this page').fill('')
  await expect(page.locator('#row-rappen_port')).toBeVisible()
})

test('it begins light, also on a device that is dark, and remembers another choice', async ({ page, files: _ }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
  expect(await paper()).toBe('rgb(248, 246, 234)')
  await page.getByRole('banner').getByRole('button', { name: 'Dark' }).click()
  await page.goto('/help.html')
  expect(await paper()).toBe('rgb(27, 26, 21)')
})

test('Marco does not see what Lea keeps private', async ({ page, files: _ }) => {
  await page.goto('/')
  await expect(page.getByText('Present for Marco')).toBeVisible()
  await page.getByRole('button', { name: 'As Marco' }).click()
  await expect(page.getByText('Present for Marco')).toBeHidden()
  await expect(page.getByText('Restaurant Krone')).toBeVisible()
})

test('the start page shows the way somebody chooses', async ({ page, files: _ }) => {
  await page.goto('/')
  await expect(page.getByText('compose.demo.yaml')).toBeVisible()
  await page.getByRole('button', { name: 'Run it on a server' }).click()
  await expect(page.getByText('compose.demo.yaml')).toBeHidden()
  await expect(page.getByText('./server/rappen check')).toBeVisible()
})

test('on a phone the menu opens and closes, and the theme stays', async ({ page, files: _ }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Menu' })
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'Menu' }).click()
  await menu.getByRole('button', { name: 'Dark' }).click()
  await menu.getByRole('link', { name: 'Commands' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Commands' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
