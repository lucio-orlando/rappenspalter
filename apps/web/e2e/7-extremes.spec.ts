import type { Page } from '@playwright/test'
import { expect, headers, inspect, layout, settled, signIn, test } from './people.ts'

const SIZES = [[360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900], [720, 450], [512, 384]] as const // the last two are 1440 and 1024 at 200 %
const SCREENS = ['/', '/year/2026', '/rows', '/trends', '/tags', '/shared-costs', '/review', '/savings', '/bills', '/ahead', '/goals', '/what-if', '/import', '/household', '/safety', '/categories', '/learned', '/check-in/2026-11']

async function everySize(page: Page, where: string) {
  const found: string[] = []
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height })
    for (const problem of await layout(page)) found.push(`${where} at ${width}: ${problem}`)
  }
  return found
}

for (const who of ['lea', 'maxi', 'noa']) {
  test(`every screen fits every size for ${who}`, async ({ guest }) => {
    test.setTimeout(180_000)
    await signIn(guest, who)
    const found: string[] = []
    for (const path of [...SCREENS, ...(who === 'maxi' ? ['/check-in/2026-10', '/rows?month=2026'] : [])]) {
      await guest.goto(path)
      if (path === '/household') for (const fold of await guest.getByRole('main').getByRole('button', { name: /^(Accounts|Who sees what)/ }).all()) await fold.click()
      found.push(...(await everySize(guest, path)))
    }
    expect(found).toEqual([])
    await guest.emulateMedia({ colorScheme: 'dark' })
    for (const path of SCREENS) {
      await guest.goto(path)
      await inspect(guest, `${path} in the dark`)
    }
  })
}

test('dialogs and changes fit every size with long names', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'maxi')
  const found: string[] = []
  await guest.goto('/rows')
  await guest.getByRole('button', { name: /Donau/ }).first().click()
  found.push(...(await everySize(guest, 'row dialog')))
  // A tag with a name of forty letters.
  await guest.goto('/tags')
  await guest.getByRole('link', { name: /^Familienferien/ }).click()
  await guest.getByRole('button', { name: 'Add spending' }).waitFor()
  found.push(...(await everySize(guest, 'tag')))
  await guest.getByRole('button', { name: 'Add spending' }).click()
  await guest.getByLabel('First day').fill('2026-01-01')
  await guest.getByLabel('Last day').fill('2026-11-30')
  await guest.getByRole('checkbox').first().waitFor()
  found.push(...(await everySize(guest, 'add spending')))
  // A month over a limit, with long names and large amounts, and the window behind it.
  const categories = (await (await guest.request.get('/api/categories')).json()) as { id: string; kind: string; parentId: string | null }[]
  const limited = categories.filter((c) => c.kind === 'FLEXIBLE' && !c.parentId)
  const limit = async (amount: number | null) => {
    expect((await guest.request.put('/api/categories/limits', { data: limited.map(({ id }) => ({ id, amount })), headers })).status()).toBe(204)
  }
  await limit(100)
  await guest.goto('/month/2026-11')
  await expect(guest.getByRole('list', { name: 'Limits' })).toBeVisible()
  found.push(...(await everySize(guest, 'month over limits')))
  await guest.getByRole('button', { name: 'Limits', exact: true }).click()
  found.push(...(await everySize(guest, 'limits')))
  await limit(null)
  await guest.goto('/shared-costs')
  for (const [button, window] of [[/(^I paid)|(paid me$)/, 'settling'], ['Change how you share', 'how it is shared'], ['Change what everyone pays for themselves', 'paid alone']] as const) {
    await guest.getByRole('button', { name: button, ...(typeof button === 'string' ? { exact: true } : {}) }).click()
    found.push(...(await everySize(guest, window)))
    await guest.keyboard.press('Escape')
  }
  // A purchase on the partner’s account, with their long name among the choices.
  await guest.goto('/rows?q=KUCHEN')
  await guest.getByRole('button', { name: /Kuchen/i }).first().click()
  await expect(guest.getByRole('group', { name: 'Who is it for?' })).toBeVisible()
  found.push(...(await everySize(guest, 'row dialog with a choice')))
  await guest.goto('/bills')
  await guest.getByRole('button', { name: /^Write the letter/ }).click()
  found.push(...(await everySize(guest, 'letter')))
  await guest.goto('/what-if')
  await guest.getByRole('button', { name: 'A different salary' }).click()
  found.push(...(await everySize(guest, 'what if with a change')))
  expect(found).toEqual([])
})

test('the keyboard reaches everything, and what has the focus can be seen', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'lea')
  for (const [width, height] of [[1440, 900], [390, 844]] as const) {
    await guest.setViewportSize({ width, height })
    for (const path of SCREENS) {
      await guest.goto(path)
      await settled(guest)
      const expected = await guest.evaluate(() => [...document.querySelectorAll<HTMLElement>('main a[href], main button:not(:disabled), main select:not(:disabled), main input:not(:disabled)')].filter((e) => e.getClientRects().length && e.tabIndex >= 0 && !e.matches('[type=radio]:not(:checked)')).length)
      const reached = new Set<string>()
      const hidden: string[] = []
      for (let i = 0; i < expected + 25; i++) {
        await guest.keyboard.press('Tab')
        const now = await guest.evaluate(() => {
          const e = document.activeElement as HTMLElement
          if (!e || e === document.body || !e.closest('main')) return null
          const target = e.closest('label') ?? e
          const { left, top, width, height } = target.getBoundingClientRect()
          const at = document.elementFromPoint(left + Math.min(width / 2, 200), top + height / 2)
          const ring = [e, target].some((x) => getComputedStyle(x).outlineStyle !== 'none' && parseFloat(getComputedStyle(x).outlineWidth) >= 2)
          e.dataset['tab'] ??= String(Math.random())
          return { id: e.dataset['tab'], name: (e.getAttribute('aria-label') ?? e.textContent ?? '').slice(0, 40), seen: !!at && (target.contains(at) || at.contains(target)), ring }
        })
        if (!now) continue
        reached.add(now.id!)
        if (!now.seen || !now.ring) hidden.push(`${now.name}${now.seen ? '' : ' is covered'}${now.ring ? '' : ' has no ring'}`)
      }
      expect.soft([...new Set(hidden)], `${path} at ${width}`).toEqual([])
      expect.soft(reached.size, `${path} at ${width}: reached of ${expected}`).toBeGreaterThanOrEqual(expected)
    }
  }
})

test('with no data, every screen says what to do next', async ({ guest }) => {
  await signIn(guest, 'noa')
  for (const path of ['/', '/review', '/savings', '/bills', '/ahead', '/what-if', '/household']) {
    await guest.goto(path)
    await settled(guest)
    await expect(guest.getByRole('main').getByRole('link', { name: 'Import a file' }), path).toHaveCount(1)
  }
  await guest.goto('/savings')
  await expect(guest.getByText('That is a good sign')).toHaveCount(0)
})

/** Pairs of words in a picture that are drawn over each other. */
const overlaps = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('svg[role=img]')].flatMap((picture) => {
      const words = [...picture.querySelectorAll('text')].map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }))
      return words.flatMap((a, i) => words.slice(i + 1).filter((b) => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 5 && b.box.top < a.box.bottom - 5).map((b) => `${a.text} on ${b.text}`))
    }),
  )

test('words in pictures never lie on top of each other', async ({ guest }) => {
  const found: string[] = []
  for (const who of ['lea', 'maxi']) {
    await signIn(guest, who)
    for (const path of ['/', '/savings', '/bills', '/ahead', '/what-if']) {
      for (const [width, height] of SIZES) {
        await guest.setViewportSize({ width, height })
        await guest.goto(path)
        await settled(guest)
        for (const pair of await overlaps(guest)) found.push(`${who} ${path} at ${width}: ${pair}`)
      }
    }
  }
  expect(found).toEqual([])
})

/** Adds up in the page how far things moved without anybody touching them. */
const watchShifts = (page: Page) =>
  page.addInitScript(() => {
    const seen = window as unknown as { shift: number }
    seen.shift = 0
    new PerformanceObserver((list) => list.getEntries().forEach((e) => (seen.shift += (e as unknown as { value: number }).value))).observe({ type: 'layout-shift', buffered: true })
  })

const shifted = (page: Page) => page.evaluate(() => (window as unknown as { shift: number }).shift)

test('nothing jumps while a screen loads slowly', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'lea')
  await watchShifts(guest)
  await guest.route('**/api/**', async (route) => {
    await new Promise((done) => setTimeout(done, 200))
    await route.continue().catch(() => {})
  })
  for (const [width, height] of [[390, 844], [1440, 900]] as const) {
    await guest.setViewportSize({ width, height })
    for (const path of SCREENS) {
      await guest.goto(path)
      await settled(guest)
      expect.soft(await shifted(guest), `${path} at ${width}`).toBeLessThan(0.02)
    }
  }
})

test('ahead says what it needs when nothing is known', async ({ guest }) => {
  await signIn(guest, 'noa')
  await guest.goto('/ahead')
  await expect(guest.getByText('Enter a salary and what a usual month costs.')).toBeVisible()
  await inspect(guest, 'ahead without data')
  await guest.getByLabel(/^Net salary/).first().fill('5000')
  await guest.getByLabel('A usual month costs').fill('4000')
  await expect(guest.getByRole('region', { name: 'What to expect' })).toContainText('12’000')
})

test('nothing jumps when the font comes late on a device whose own font is wider', async ({ guest }) => {
  test.setTimeout(120_000)
  await signIn(guest, 'lea')
  await watchShifts(guest)
  let late = 0
  await guest.route('**/*.woff2', async (route) => {
    late++
    await new Promise((done) => setTimeout(done, 1000))
    await route.continue().catch(() => {})
  })
  await guest.route('**/*.css', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replaceAll('system-ui', 'Verdana, "DejaVu Sans"') })
  })
  await guest.setViewportSize({ width: 390, height: 844 })
  for (const path of SCREENS) {
    await guest.goto(path)
    await settled(guest)
    expect.soft(await shifted(guest), path).toBeLessThan(0.02)
  }
  expect(late).toBeGreaterThan(0)
})
