import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { AppModule } from './app.module.js'
import { secret } from './auth/session.js'

/** The web app sends everybody to the first one. The others are for talking to the api directly on this computer. */
const THIS_COMPUTER = ['rappenspalter.localhost', 'localhost', '127.0.0.1', '[::1]']

/**
 * A website can point its own name at this computer and then talk to the api as if it belonged to it.
 * So only known names get an answer. A server adds its own with ALLOWED_HOSTS, separated by commas.
 */
const isKnownHost = (host = '') => {
  const name = host.replace(/:\d+$/, '').toLowerCase()
  return [...THIS_COMPUTER, ...(process.env['ALLOWED_HOSTS'] ?? '').split(',').map((h) => h.trim().toLowerCase())].some((known) => known !== '' && known === name)
}

export function configure(app: INestApplication): void {
  app.use((request: Request, response: Response, next: NextFunction) => {
    if (isKnownHost(request.headers.host)) next()
    else response.status(403).json({ code: 'invalid' })
  })
  app.setGlobalPrefix('api')
  app.use((_: Request, response: Response, next: NextFunction) => {
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    next()
  })
}

export async function createApp(): Promise<INestApplication> {
  secret()
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error', 'warn'] })
  app.disable('x-powered-by')
  // The undo of a rule can carry a few thousand rows.
  app.useBodyParser('json', { limit: '2mb' })
  configure(app)
  app.enableShutdownHooks()
  return app
}
