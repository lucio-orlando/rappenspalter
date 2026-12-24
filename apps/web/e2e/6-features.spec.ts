import { readFile } from 'node:fs/promises'
import { expect, inspect, PHONE, pickCategory, settled, test } from './people.ts'

test('a double charge is asked about, waits for the refund, and can be taken back', async ({ lea, marco }) => {
  await lea.goto('/month/2026-11')
  const box = lea.getByRole('region', { name: 'Was this charged twice?' })
  await expect(box).toContainText(/Amavita CHF\s42\.60 on 10 and 11\sNovember/)
  await box.getByRole('button', { name: 'Ask for it back: Amavita' }).click()
  await expect(box).toContainText('This goes away when the refund is imported.')
  await marco.setViewportSize(PHONE)
  await marco.goto('/month/2026-11')
  await inspect(marco, 'a claimed double charge on a phone')
  await marco.getByRole('button', { name: 'It is settled: Amavita' }).click()
  await expect(marco.getByRole('region', { name: 'Was this charged twice?' })).toHaveCount(0)
  await marco.getByRole('button', { name: 'Undo' }).click()
  await expect(marco.getByRole('button', { name: 'It is settled: Amavita' })).toBeVisible()
})

test('a contract writes its own cancellation letter', async ({ lea }) => {
  await lea.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await lea.goto('/bills')
  const write = lea.getByRole('button', { name: /^Write the letter: / }).first()
  const name = (await write.getAttribute('aria-label'))!.replace('Write the letter: ', '')
  await write.click()
  const dialog = lea.getByRole('dialog')
  await expect(dialog).toContainText(/Send it registered, by \d+\s\w+\s20\d\d at the latest\./)
  await expect(dialog.getByLabel('Letter')).toHaveValue(new RegExp(`Kündigung: ${name}[\\s\\S]*fristgerecht per \\d+\\.\\d+\\.20\\d\\d`))
  await inspect(lea, 'letter dialog')
  await dialog.getByText('Français').click()
  await expect(dialog.getByLabel('Letter')).toHaveValue(/Résiliation/)
  await dialog.getByRole('button', { name: 'Copy' }).click()
  await expect(dialog.getByText('Copied.')).toBeVisible()
  expect(await lea.evaluate(() => navigator.clipboard.readText())).toContain('Résiliation')
  // On paper there is the letter and nothing else.
  await lea.emulateMedia({ media: 'print' })
  await expect(lea.locator('body > .print-only')).toBeVisible()
  await expect(dialog).toBeHidden()
  await lea.emulateMedia({ media: 'screen' })
  await lea.setViewportSize(PHONE)
  await inspect(lea, 'letter dialog on a phone')
  await dialog.getByRole('button', { name: 'I sent it' }).click()
  await expect(lea.getByRole('button', { name: `Not cancelled after all: ${name}` })).toBeVisible()
})

test('a whole year goes into one file', async ({ lea }) => {
  await lea.goto('/rows')
  await lea.getByLabel('Month or year').selectOption('All of 2026')
  await pickCategory(lea.getByRole('button', { name: /^Category:/ }), 'Health')
  await expect(lea.getByRole('heading', { level: 1 })).toHaveText('Health in 2026')
  await settled(lea)
  const [, count] = /(\d+) rows/.exec((await lea.getByText(/without transfers/).textContent())!)!
  const waiting = lea.waitForEvent('download')
  await lea.getByRole('link', { name: 'Save as CSV' }).click()
  const file = await waiting
  expect(file.suggestedFilename()).toBe('rows-2026.csv')
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\r\n')
  expect(lines).toHaveLength(Number(count) + 1)
  expect(lines.slice(1).every((line) => line.startsWith('2026-') && /;Health(: [^;]+)?;/.test(line))).toBe(true)
})

test('the goal of the check-in before is there in the month', async ({ marco }) => {
  await marco.goto('/month/2026-11')
  await expect(marco.getByText('Your goal this month')).toBeVisible()
})
