import { HttpException, HttpStatus } from '@nestjs/common'
import type { ErrorCode } from '@rappen/core'

const STATUS: Record<ErrorCode, HttpStatus> = {
  'login-failed': HttpStatus.UNAUTHORIZED,
  'signed-out': HttpStatus.UNAUTHORIZED,
  'too-many-attempts': HttpStatus.TOO_MANY_REQUESTS,
  'not-found': HttpStatus.NOT_FOUND,
  invalid: HttpStatus.BAD_REQUEST,
  'file-too-large': HttpStatus.PAYLOAD_TOO_LARGE,
  'splits-do-not-balance': HttpStatus.UNPROCESSABLE_ENTITY,
  'transfer-is-shared': HttpStatus.CONFLICT,
  'import-not-ready': HttpStatus.UNPROCESSABLE_ENTITY,
  'already-running': HttpStatus.CONFLICT,
  'baseline-too-short': HttpStatus.UNPROCESSABLE_ENTITY,
  'not-ready': HttpStatus.CONFLICT,
  'code-wrong': HttpStatus.BAD_REQUEST,
  'setup-code-wrong': HttpStatus.BAD_REQUEST,
  'phone-code-wrong': HttpStatus.BAD_REQUEST,
  'password-wrong': HttpStatus.BAD_REQUEST,
  'proof-needed': HttpStatus.BAD_REQUEST,
  'password-weak': HttpStatus.BAD_REQUEST,
  'password-outdated': HttpStatus.FORBIDDEN,
  'link-wrong': HttpStatus.BAD_REQUEST,
  'name-taken': HttpStatus.CONFLICT,
  'email-taken': HttpStatus.CONFLICT,
  'balance-changed': HttpStatus.CONFLICT,
  'too-late-to-undo': HttpStatus.CONFLICT,
  unexpected: HttpStatus.INTERNAL_SERVER_ERROR,
}

/** An error a person can act on. The web app has the words for each code. */
export class AppError extends HttpException {
  constructor(readonly code: ErrorCode) {
    super({ code }, STATUS[code])
  }
}

export const notFound = () => new AppError('not-found')
