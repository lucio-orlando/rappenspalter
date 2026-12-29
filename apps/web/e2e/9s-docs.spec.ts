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
    await page.emulateMedia({ colorScheme })
    for (const file of files) {
      await page.goto(`/${file}`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${file} is too wide`).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      problems.push(...violations.map((v) => `${file} ${v.id} ${v.nodes[0]?.html}`))
    }
    expect(problems).toEqual([])
  })
}

test('the search finds a setting and leads to it', async ({ page, files: _ }) => {
  await page.goto('/')
  await page.keyboard.press('/')
  await page.keyboard.type('RAPPEN_DB_PORT')
  await page.locator('#found a', { hasText: 'With Node.js on your computer' }).click()
  await expect(page).toHaveURL(/configuration\.html#with-nodejs-on-your-computer$/)
  await expect(page.getByRole('heading', { name: 'With Node.js on your computer' })).toBeInViewport()
})

test('Marco does not see what Lea keeps private', async ({ page, files: _ }) => {
  await page.goto('/')
  await expect(page.getByText('Birthday present')).toBeVisible()
  await page.getByRole('button', { name: 'As Marco' }).click()
  await expect(page.getByText('Birthday present')).toBeHidden()
  await expect(page.getByText('Restaurant Krone')).toBeVisible()
})

test('on a phone the menu opens and closes, and the theme stays', async ({ page, files: _ }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Commands' })).toBeHidden()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: 'Dark' }).click()
  await page.getByRole('link', { name: 'Commands' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Commands' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
})
