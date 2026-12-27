import { type CanActivate, createParamDecorator, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { isLanguage, type LoginNext } from '@rappen/core'
import { AppError } from '../common/errors.js'
import { isServer, settings } from '../common/settings.js'
import type { Viewer, ViewerRequest } from '../common/viewer.js'
import { type SessionRow, Sessions } from './sessions.js'
import { visitorOf } from './visitor.js'

const PUBLIC = 'public', HALFWAY = 'halfway'
export const Public = () => SetMetadata(PUBLIC, true)
/** Also, or with `only` just, for a login that still misses this. Every other route is closed to it. */
export const Halfway = (next: LoginNext, only = false) => SetMetadata(HALFWAY, { next, only })

type SessionRequest = ViewerRequest & { session?: SessionRow }
export const CurrentSession = createParamDecorator((_: unknown, context: ExecutionContext): SessionRow => context.switchToHttp().getRequest<SessionRequest>().session!)

export const viewerOf = ({ user }: SessionRow): Viewer => ({ userId: user.id, householdId: user.householdId, language: isLanguage(user.language) ? user.language : 'en' })

/** Every route needs a complete login unless it says otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: Sessions,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SessionRequest>()
    if (!['GET', 'HEAD'].includes(request.method)) {
      // A custom header cannot be sent across origins without permission, which stops forged requests.
      if (request.headers['x-rappen'] !== '1') throw new AppError('invalid')
      const { origin } = request.headers
      if (isServer() && origin !== undefined && origin !== settings.origin()) throw new AppError('invalid')
    }
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [context.getHandler(), context.getClass()])) return true

    const session = await this.sessions.find(request.headers.cookie)
    const halfway = this.reflector.get<{ next: LoginNext; only: boolean } | undefined>(HALFWAY, context.getHandler())
    if (!session || (session.next ? session.next !== halfway?.next : halfway?.only)) throw new AppError('signed-out')
    if (!session.next) await this.sessions.seen(session, visitorOf(request))
    request.session = session
    if (!session.next) request.viewer = viewerOf(session)
    return true
  }
}
