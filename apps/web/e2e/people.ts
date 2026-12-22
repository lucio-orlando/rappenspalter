import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Browser, type Page } from '@playwright/test'
import path from 'node:path'

export const PHONE = { width: 390, height: 844 }
export const sample = (name: string) => path.resolve('../../.data/rappen_e2e-samples', name)

/** Any error or warning in the browser console fails the test that caused it. */
function watch(page: Page, problems: string[]) {
  page.on('console', (message) => ['error', 'warning'].includes(message.type()) && problems.push(message.text()))
  page.on('pageerror', (error) => problems.push(String(error)))
}

export const test = base.extend<{ guest: Page; lea: Page; marco: Page; problems: string[] }>({
  problems: async ({ browserName: _ }, use) => {
    const problems: string[] = []
    await use(problems)
    expect(problems, 'browser console').toEqual([])
  },
  guest: async ({ browser, problems }, use) => {
    const page = await open(browser, null, problems)
    await use(page)
    await page.context().close()
  },
  lea: async ({ browser, problems }, use) => {
    const page = await open(browser, 'lea', problems)
    await use(page)
    await page.context().close()
  },
  marco: async ({ browser, problems }, use) => {
    const page = await open(browser, 'marco', problems)
    await use(page)
    await page.context().close()
  },
})

async function open(browser: Browser, name: string | null, problems: string[]) {
  const context = await browser.newContext()
  const page = await context.newPage()
  watch(page, problems)
  if (name) {
    const answer = await context.request.post('/api/auth/demo', { data: { email: `${name}@example.com` }, headers: { 'x-rappen': '1' } })
    expect(answer.status()).toBe(204)
  }
  return page
}

export async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !document.querySelector('.animate-breathe'))
  // Entering elements are see-through for a moment, which would look like weak contrast.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))))
}

/** Accessibility rules, no sideways scrolling, and targets a thumb can hit. */
export async function inspect(page: Page, where: string) {
  await settled(page)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${where}: accessibility`).toEqual([])
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(wide, `${where}: sideways scrolling`).toBeLessThanOrEqual(0)
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, a[href], select, input:not([type=file])')].flatMap((element) => {
      // Hidden inputs are drawn by their label. A checkbox is as large as the label around it.
      const target = element.matches('input') ? (element.closest('label') ?? element) : element
      const { width, height } = target.getBoundingClientRect()
      if (width <= 1 || height <= 1 || element.closest('[aria-hidden=true]') || element.classList.contains('sr-only')) return []
      return height < 41.5 ? [`${element.tagName} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').slice(0, 40)}" ${Math.round(width)}x${Math.round(height)}`] : []
    }),
  )
  expect(small, `${where}: small targets`).toEqual([])
}
export { expect }
