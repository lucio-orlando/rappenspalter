import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { type Connect, defineConfig, type Plugin } from 'vite'

const api = { '/api': `http://127.0.0.1:${process.env['RAPPEN_API_PORT'] ?? 4711}` }
const port = Number(process.env['RAPPEN_WEB_PORT'] ?? 4710)

/**
 * Browsers send cookies to every port of a host, so on `localhost` other apps on this computer would get the login.
 * This name also leads to this computer, and nobody else uses it.
 */
const HOST = 'rappenspalter.localhost'
const forward: Connect.NextHandleFunction = (request, response, next) => {
  const [, name, portPart = ''] = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.exec(request.headers.host ?? '') ?? []
  // The scripts ask here whether the app is up.
  if (!name || request.url === '/api/health') return next()
  if (request.url?.startsWith('/api')) return void response.writeHead(403, { 'Content-Type': 'application/json' }).end('{"code":"invalid"}')
  // Logins from before the app had its own name.
  const forget = ['rappen_session', 'rappen_home'].map((cookie) => `${cookie}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict`)
  response.writeHead(307, { Location: `http://${HOST}${portPart}${request.url ?? '/'}`, 'Set-Cookie': forget, 'Cache-Control': 'no-store' }).end()
}
const ownAddress: Plugin = {
  name: 'own-address',
  configureServer: (server) => void server.middlewares.use(forward),
  configurePreviewServer: (server) => void server.middlewares.use(forward),
}

// No scripts, styles, fonts, or requests from anywhere else.
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export default defineConfig({
  plugins: [ownAddress, react(), tailwind()],
  // Vite locks this folder. One per port lets your household, the demo, and the tests run side by side.
  cacheDir: `node_modules/.vite-${port}`,
  server: { host: '127.0.0.1', port, strictPort: true, proxy: api },
  preview: { host: '127.0.0.1', port, strictPort: true, proxy: api, headers },
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
})
