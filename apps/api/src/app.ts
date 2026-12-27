import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { AppModule } from './app.module.js'
import { isOnline, problemsWithSettings, settings } from './common/settings.js'

/** The web app sends everybody to the first one. The others are for talking to the api directly on this computer. */
const THIS_COMPUTER = ['rappenspalter.localhost', 'localhost', '127.0.0.1', '[::1]']

/**
 * A website can point its own name at this computer and then talk to the api as if it belonged to it.
 * So only known names get an answer: on the internet the one of PUBLIC_URL or DEMO_URL, otherwise those of this computer and of ALLOWED_HOSTS.
 */
const isKnownHost = (host = '') => {
  const name = host.replace(/:\d+$/, '').toLowerCase()
  if (isOnline()) return name === settings.host()
  return [...THIS_COMPUTER, ...(process.env['ALLOWED_HOSTS'] ?? '').split(',').map((h) => h.trim().toLowerCase())].some((known) => known !== '' && known === name)
}

export function configure(app: INestApplication): void {
  app.use((request: Request, response: Response, next: NextFunction) => {
    // The health check of a container asks from inside.
    if (isKnownHost(request.headers.host) || request.path === '/api/health') next()
    else response.status(403).json({ code: 'invalid' })
  })
  app.setGlobalPrefix('api')
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'")
    if (isOnline()) response.setHeader('Strict-Transport-Security', 'max-age=31536000')
    next()
  })
}

export async function createApp(): Promise<INestApplication> {
  const problems = problemsWithSettings()
  if (problems.length) throw new Error(`Not started, because of the settings:\n- ${problems.join('\n- ')}`)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] })
  app.disable('x-powered-by')
  // One proxy stands in front of a server. What it says about the visitor counts, and nothing before it.
  if (isOnline()) app.set('trust proxy', 1)
  // The undo of a rule can carry a few thousand rows.
  app.useBodyParser('json', { limit: '2mb' })
  configure(app)
  app.enableShutdownHooks()
  return app
}
