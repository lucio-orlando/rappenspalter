import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, signIn, test } from './people.ts'

test('other apps on this computer never get the login', async ({ guest }) => {
  const seen: (string | undefined)[] = []
  const other = createServer((request, response) => {
    seen.push(request.headers.cookie)
    response.setHeader('content-type', 'text/html').end('<title>Another app</title><link rel="icon" href="data:,">')
  })
  await new Promise<void>((ready) => other.listen(0, '127.0.0.1', ready))
  try {
    await signIn(guest, 'lea')
    await guest.goto('/bills')
    await expect(guest).toHaveURL('/bills')
    await guest.goto(`http://localhost:${(other.address() as AddressInfo).port}/`)
    expect(seen).toEqual([undefined])
  } finally {
    other.close()
  }
})

for (const old of ['localhost', '127.0.0.1']) {
  test(`${old} leads to the address of the app, and leaves no login behind`, async ({ guest }) => {
    const from = `http://${old}:4750`
    await guest.context().addCookies(['rappen_session', 'rappen_home'].map((name) => ({ name, value: 'from-before', url: from })))
    await guest.goto(`${from}/login?idle=true`)
    await expect(guest).toHaveURL('http://rappenspalter.localhost:4750/login?idle=true')
    expect(await guest.context().cookies(from)).toEqual([])
    expect((await guest.request.get(`${from}/api/auth/session`)).status()).toBe(403)
    expect((await guest.request.get(`${from}/api/health`)).status()).toBe(200)
  })
}
