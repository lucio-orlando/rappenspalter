import { createApp } from './app.js'

const app = await createApp()
await app.listen(Number(process.env['PORT'] ?? 4711), process.env['LISTEN'] ?? '127.0.0.1')
