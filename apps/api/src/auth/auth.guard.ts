import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AppError } from '../common/errors.js'
import type { ViewerRequest } from '../common/viewer.js'
import { AuthService } from './auth.service.js'

const PUBLIC = 'public'
export const Public = () => SetMetadata(PUBLIC, true)

/** Every route needs a session unless it says otherwise. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<ViewerRequest>()
    // A custom header cannot be sent across origins without permission, which stops forged requests.
    if (!['GET', 'HEAD'].includes(request.method) && request.headers['x-rappen'] !== '1') throw new AppError('invalid')
    if (this.reflector.getAllAndOverride<boolean>(PUBLIC, [context.getHandler(), context.getClass()])) return true

    const viewer = await this.auth.viewerOf(request.headers.cookie)
    if (!viewer) throw new AppError('signed-out')
    request.viewer = viewer
    return true
  }
}
