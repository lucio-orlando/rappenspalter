import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { from, lastValueFrom, type Observable } from 'rxjs'
import { PrismaService } from './prisma.service.js'
import type { ViewerRequest } from './viewer.js'

const LOCKS_ITSELF = 'locks-itself'
/** For a handler that waits for its turn on its own, because it first has to receive a file. */
export const LocksItself = () => SetMetadata(LOCKS_ITSELF, true)

/**
 * Every change waits for the one before it in the same household. It is here and not in each
 * service, so that a new endpoint cannot forget it. Reading never waits.
 */
@Injectable()
export class OneAtATime implements NestInterceptor {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const { method, viewer } = context.switchToHttp().getRequest<ViewerRequest>()
    if (method === 'GET' || !viewer || this.reflector.get<boolean>(LOCKS_ITSELF, context.getHandler())) return next.handle()
    return from(this.prisma.exclusively(viewer.householdId, () => lastValueFrom(next.handle(), { defaultValue: undefined })))
  }
}
