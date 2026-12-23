import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common'
import type { ErrorCode } from '@rappen/core'
import type { Request, Response } from 'express'
import { AppError } from './errors.js'

const codeFor = (status: number): ErrorCode =>
  status === 404 ? 'not-found' : status === 413 ? 'file-too-large' : status < 500 ? 'invalid' : 'unexpected'

/** It was there when the request came in, and somebody else deleted it before its turn. */
const isGone = (error: unknown) => (error as { code?: unknown } | null)?.code === 'P2025'

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Error')

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp()
    const response = http.getResponse<Response>()
    const status = error instanceof HttpException ? error.getStatus() : isGone(error) ? 404 : 500
    if (status >= 500) {
      // Never the message, the URL, or the body: they can contain what somebody bought.
      const { method, route } = http.getRequest<Request & { route?: { path: string } }>()
      const name = error instanceof Error ? error.name : 'Unknown'
      const code = (error as { code?: unknown } | null)?.code
      this.log.error(`${method} ${route?.path ?? '?'} failed: ${name}${typeof code === 'string' ? ` ${code}` : ''}`)
    }
    response.status(status).json({ code: error instanceof AppError ? error.code : codeFor(status) })
  }
}
