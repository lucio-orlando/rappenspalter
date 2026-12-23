import { expect, inspect, PHONE, sample, settled, test } from './people.ts'

test('several files at once: preview, import, undo, and the same file twice changes nothing', async ({ lea }) => {
  await lea.goto('/import')
  await lea.getByTestId('files').setInputFiles([sample('household-account-overlap.camt053.xml'), sample('lea-visa.csv')])
  const button = lea.getByRole('button', { name: /^Import \d+ transactions$/ })
  await expect(button).toBeVisible()
  await expect(lea.getByText('already here, left alone')).toBeVisible()
  const count = Number((await button.textContent())!.match(/\d+/)![0])
  await button.click()
  await expect(lea.getByText(`${count} rows imported.`)).toBeVisible()

  await lea.goto('/import')
  await lea.getByTestId('files').setInputFiles([sample('household-account-overlap.camt053.xml'), sample('lea-visa.csv')])
  await expect(lea.getByText('There is nothing new in these files.')).toBeVisible()
  await expect(lea.getByText('You imported this exact file before.')).toHaveCount(2)
  await expect(lea.getByRole('button', { name: /^Import \d+/ })).toHaveCount(0)

  for (const name of ['lea-visa.csv', 'household-account-overlap.camt053.xml']) {
    await lea.goto('/import')
    await lea.getByRole('button', { name: `Undo the import of ${name}` }).first().click()
    await lea.getByRole('button', { name: 'Undo import' }).click()
    await expect(lea.getByText('Import undone.')).toBeVisible()
  }
  await lea.goto('/import')
  await lea.getByTestId('files').setInputFiles([sample('household-account-overlap.camt053.xml'), sample('lea-visa.csv')])
  await expect(lea.getByRole('button', { name: `Import ${count} transactions` })).toBeVisible()
})

test('a new CSV layout: columns are guessed, changed live, and remembered', async ({ marco }) => {
  await marco.goto('/import')
  await marco.getByTestId('files').setInputFiles(sample('marco-account.csv'))
  await marco.getByRole('button', { name: 'Marco’s account' }).click()
  await expect(marco.getByRole('heading', { name: 'Does this look right?' })).toBeVisible()
  await expect(marco.getByRole('combobox')).toHaveCount(0)
  await marco.getByRole('button', { name: 'Something is wrong' }).click()
  const use = marco.getByRole('button', { name: 'Go on with these rows' })
  await marco.getByText('One column', { exact: true }).click()
  await expect(marco.getByText('The amount is still missing.')).toBeVisible()
  await expect(use).toBeDisabled()
  await marco.getByText('Out and in apart', { exact: true }).click()
  await marco.getByLabel('Money out').selectOption({ index: 1 })
  await expect(use).toBeDisabled()
  await marco.getByLabel('Money in').selectOption({ index: 2 })
  await expect(marco.getByText(/bookings are readable|lines are bookings/)).toBeVisible()
  await use.click()
  await marco.getByRole('button', { name: /^Import \d+ transactions?$/ }).click()
  await expect(marco.getByText(/rows? imported\./)).toBeVisible()
  await marco.goto('/import')
  await marco.getByTestId('files').setInputFiles(sample('marco-account.csv'))
  await expect(marco.getByText('There is nothing new in these files.')).toBeVisible()
})

test('files can be dropped on any screen', async ({ lea }) => {
  await lea.goto('/bills')
  await settled(lea)
  const data = await lea.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['hello'], 'letter.pdf'))
    return transfer
  })
  await lea.dispatchEvent('body', 'dragenter', { dataTransfer: data })
  await expect(lea.getByText('Drop them. The rest happens here.')).toBeVisible()
  await lea.dispatchEvent('body', 'drop', { dataTransfer: data })
  await expect(lea).toHaveURL('/import')
  await expect(lea.getByRole('alert')).toContainText('This is neither camt.053 nor CSV.')
})

test('an export from UBS with 15 columns needs one look and no choices', async ({ marco }) => {
  const line = (day: number, out: string, into: string, texts: string) => `2026-12-0${day};10:11:12;2026-12-0${day};2026-12-0${day};CHF;${out};${into};;1976.55;R${day};${texts};;`
  const file = [
    'Kontonummer:;0999 00000000.00;', 'Bewertet in:;CHF;', '',
    'Abschlussdatum;Abschlusszeit;Buchungsdatum;Valutadatum;Währung;Belastung;Gutschrift;Einzelbetrag;Saldo;Transaktions-Nr.;Beschreibung1;Beschreibung2;Beschreibung3;Fussnoten;',
    line(1, '-18.00', '', '"Buchhandlung Muster;5600 Lenzburg";"16019999-0 09/28; Zahlung Debitkarte";"Transaktions-Nr. 9999353TI1234599"'),
    line(2, '-1800.00', '', '"Immo Muster AG;Bahnhofstrasse 1;5000 Aarau;CH";"Dauerauftrag";"Zahlungsgrund: Miete Dezember; Kosten: Kontoführung; Transaktions-Nr. 9999001TO0011111"'),
    line(3, '', '5000.00', '"Arbeit AG;8000 Zuerich";"Salaerzahlung";"Zahlungsgrund: Dezember; Transaktions-Nr. 9999001ZC0011111"'),
  ].join('\n')
  await marco.goto('/import')
  await marco.getByTestId('files').setInputFiles({ name: 'transactions.csv', mimeType: 'text/csv', buffer: Buffer.from(file) })
  await marco.getByRole('button', { name: 'Marco’s account' }).click()
  for (const name of ['Buchhandlung Muster', 'Immo Muster AG', 'Arbeit AG']) await expect(marco.getByText(name, { exact: true })).toBeVisible()
  await expect(marco.getByText('All 3 bookings are readable.')).toBeVisible()
  const look = async (where: string) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      await marco.emulateMedia({ colorScheme })
      for (const size of [PHONE, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
        await marco.setViewportSize(size)
        await inspect(marco, where)
      }
    }
  }
  await look('columns')
  await marco.getByRole('button', { name: 'Something is wrong' }).click()
  await expect(marco.getByLabel('Which date counts?').locator('option:checked')).toHaveText('Buchungsdatum: 2026-12-01')
  // Only what can be a detail: no time, no currency, no transaction number.
  await expect(marco.getByRole('group', { name: 'What else do you want to keep?' }).getByRole('checkbox')).toHaveCount(2)
  await marco.getByText('File settings').click()
  await look('questions about columns')
  // Fewer details never change the names.
  await marco.getByLabel(/^Beschreibung3/).uncheck()
  await expect(marco.getByText('Immo Muster AG', { exact: true })).toBeVisible()
  await marco.getByRole('button', { name: 'Go on with these rows' }).click()
  await expect(marco.getByRole('button', { name: 'Import 3 transactions' })).toBeVisible()
})
