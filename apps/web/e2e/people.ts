import AxeBuilder from '@axe-core/playwright'
import { test as base, expect, type Browser, type Locator, type Page } from '@playwright/test'
import path from 'node:path'

export const PHONE = { width: 390, height: 844 }
export const headers = { 'x-rappen': '1' }
/** What the api answers to whoever is signed in on this page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const get = async <T = any>(page: Page, path: string) => (await (await page.request.get(`/api/${path}`)).json()) as T
/** As the app writes whole francs, with a plain space. */
export const francs = (rappen: number) => `CHF ${rappen < 0 && Math.round(-rappen / 100) !== 0 ? '−' : ''}${Math.round(Math.abs(rappen) / 100).toLocaleString('en-US').replaceAll(',', '’')}`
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
  if (name) await signIn(page, name)
  return page
}

export async function signIn(page: Page, name: string) {
  const answer = await page.request.post('/api/auth/demo', { data: { email: `${name}@example.com` }, headers })
  expect(answer.status()).toBe(204)
}

export async function settled(page: Page) {
  await page.waitForLoadState('networkidle')
  await page.waitForFunction(() => !document.querySelector('.animate-breathe'))
  // Entering elements are see-through for a moment, which would look like weak contrast.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))))
}

/** A main category on the first level of the picker, whatever its number of subcategories. */
export const mainOption = (picker: Locator, name: string) => picker.getByRole('option', { name: new RegExp(`^${name}((: [^,]+)?, \\d+ subcategor(y|ies))?$`) })

/** Opens the picker behind a "Category" button and takes one, by its full name. */
export async function pickCategory(button: Locator, name: string, title = 'Pick a category') {
  const picker = button.page().getByRole('dialog', { name: title })
  const [main, part] = name.split(': ') as [string, string?]
  await button.click()
  await expect(picker.getByRole('option').first()).toBeVisible()
  const back = picker.getByRole('button', { name: 'Back to all categories' })
  if (await back.isVisible()) await back.click()
  await mainOption(picker, main).click()
  if (part) await picker.getByRole('option', { name, exact: true }).click()
  else if (await picker.isVisible()) await picker.getByRole('option').first().click()
}

/** Accessibility rules, no sideways scrolling, and targets a thumb can hit. */
export async function inspect(page: Page, where: string) {
  await settled(page)
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`), `${where}: accessibility`).toEqual([])
  expect(await layout(page), where).toEqual([])
}

/** The same screen in light and dark, from a small phone to a desk. */
export async function look(page: Page, where: string) {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    for (const size of [{ width: 360, height: 740 }, PHONE, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size)
      await inspect(page, where)
    }
  }
}

/** What does not fit: sideways scrolling, words cut off, things outside the window, and targets a thumb misses. */
export async function layout(page: Page): Promise<string[]> {
  await settled(page)
  return page.evaluate(async () => {
    // Pictures follow a new window size one frame later.
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    const problems = new Set<string>()
    const { scrollWidth, clientWidth } = document.documentElement
    if (scrollWidth > clientWidth) problems.add(`${scrollWidth - clientWidth} px of sideways scrolling`)
    const name = (e: Element) => (e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).trim().slice(0, 40)
    const drawn = (e: Element) => {
      const { width, height } = e.getBoundingClientRect()
      return width > 1 && height > 1 && !e.closest('.sr-only, [aria-hidden=true]') && getComputedStyle(e).visibility !== 'hidden'
    }
    for (const element of document.querySelectorAll<HTMLElement>('button, a[href], select, textarea, input:not([type=file])')) {
      // Hidden inputs are drawn by their label. A checkbox is as large as the label around it.
      const target = element.matches('input') ? (element.closest('label') ?? element) : element
      if (!drawn(target) || (target === element && element.classList.contains('sr-only'))) continue
      const { width, height } = target.getBoundingClientRect()
      if (width < 43.9 || height < 43.9) problems.add(`"${name(element)}" is only ${Math.round(width)} x ${Math.round(height)}`)
    }
    for (const element of document.querySelectorAll<HTMLElement>('main *, [role=dialog] *')) {
      if (!drawn(element) || element.closest('svg, [data-scrolls]')) continue
      const { left, right } = element.getBoundingClientRect()
      if (right > clientWidth + 1 || left < -1) problems.add(`"${name(element)}" leaves the window`)
      if (!element.children.length && element.textContent?.trim() && element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).display !== 'inline') problems.add(`"${name(element)}" is cut off`)
    }
    // A picture that is larger than its place lies over the words above it.
    for (const picture of document.querySelectorAll('svg[role=img]')) {
      if (!drawn(picture)) continue
      const { top } = picture.getBoundingClientRect()
      const highest = Math.min(...[...picture.querySelectorAll('rect, text, path')].filter((e) => !e.closest('defs')).map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top))
      if (top - highest > 4) problems.add(`a picture rises ${Math.round(top - highest)} px above its place`)
    }
    // Only a word longer than its column may break. Short ones move to the next line as a whole.
    for (const area of document.querySelectorAll('body')) {
      const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.parentElement || !drawn(node.parentElement) || node.parentElement.closest('svg, textarea, option')) continue
        for (const word of node.textContent!.matchAll(/\p{L}{2,14}(?![\p{L}\p{N}])/gu)) {
          if (/[\p{L}\p{N}]/u.test(node.textContent![word.index - 1] ?? '')) continue
          const range = document.createRange()
          range.setStart(node, word.index)
          range.setEnd(node, word.index + word[0].length)
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) problems.add(`"${word[0]}" is broken in two`)
        }
      }
    }
    // The names in the bar at the bottom of a phone must not run into each other.
    const names = [...document.querySelectorAll('nav a')].map((a) => {
      const range = document.createRange()
      range.selectNodeContents(a)
      return { text: a.textContent, ...range.getBoundingClientRect().toJSON() as DOMRect }
    })
    names.forEach((a, i) => {
      const next = names[i + 1]
      if (next && Math.abs(next.top - a.top) < 4 && next.left - a.right < 6) problems.add(`"${a.text}" and "${next.text}" are ${Math.round(next.left - a.right)} px apart`)
    })
    return [...problems]
  })
}
export { expect }
