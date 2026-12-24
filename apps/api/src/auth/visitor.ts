import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'

/** Who knocks: before anybody knows whether they live here. */
export interface Visitor {
  address: string
  /** "Firefox, Linux". Told by the browser, so it helps people to recognise a device and proves nothing. */
  device: string
  cookies: string | undefined
}

const pick = (agent: string, known: [RegExp, string][]) => known.find(([pattern]) => pattern.test(agent))?.[1]
export function deviceOf(agent = ''): string {
  const browser = pick(agent, [[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']])
  const system = pick(agent, [[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X|Macintosh/, 'Mac'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']])
  return [browser, system].filter(Boolean).join(', ') || '?'
}

export const visitorOf = (request: Request): Visitor => ({ address: request.ip ?? '', device: deviceOf(request.headers['user-agent']), cookies: request.headers.cookie })
export const FromVisitor = createParamDecorator((_: unknown, context: ExecutionContext): Visitor => visitorOf(context.switchToHttp().getRequest<Request>()))
