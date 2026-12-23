import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const api = { '/api': `http://127.0.0.1:${process.env['RAPPEN_API_PORT'] ?? 4711}` }
const port = Number(process.env['RAPPEN_WEB_PORT'] ?? 4710)

// No scripts, styles, fonts, or requests from anywhere else.
const headers = {
  'Content-Security-Policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
}

export default defineConfig({
  plugins: [react(), tailwind()],
  // Vite locks this folder. One per port lets your household, the demo, and the tests run side by side.
  cacheDir: `node_modules/.vite-${port}`,
  server: { host: '127.0.0.1', port, strictPort: true, proxy: api },
  preview: { host: '127.0.0.1', port, strictPort: true, proxy: api, headers },
  build: { target: 'es2023', chunkSizeWarningLimit: 700 },
})
