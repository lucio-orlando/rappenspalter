import 'reflect-metadata'
import type { INestApplication } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { NextFunction, Request, Response } from 'express'
import { AppModule } from './app.module.js'
import { secret } from './auth/session.js'

export function configure(app: INestApplication): void {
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
