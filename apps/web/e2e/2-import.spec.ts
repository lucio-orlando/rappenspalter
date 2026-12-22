import { expect, sample, settled, test } from './people.ts'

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
  await expect(marco.getByText('Tell us what the columns mean')).toBeVisible()
  const text = marco.getByLabel('Meaning of Buchungstext').filter({ visible: true })
  await text.selectOption('Leave out')
  await expect(marco.getByText('Pick the column with the text.')).toBeVisible()
  await expect(marco.getByRole('button', { name: 'Use these columns' })).toBeDisabled()
  await text.selectOption('Text')
  await expect(marco.getByText(/lines are readable/)).toBeVisible()
  await marco.getByRole('button', { name: 'Use these columns' }).click()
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
