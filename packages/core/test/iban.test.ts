import { expect, it } from 'vitest'
import { isIban } from '../src/index.js'

it('knows a complete IBAN by its check digits, however it is typed', () => {
  expect(['CH93 0076 2011 6238 5295 7', 'ch9300762011623852957', 'DE89370400440532013000'].map(isIban)).toEqual([true, true, true])
  expect(['', 'CH93 0076 2011 6238 5295', 'CH93 0076 2011 6238 5297 5', 'my account', 'CH00', '1234567890123456'].map(isIban)).toEqual([false, false, false, false, false, false])
})
