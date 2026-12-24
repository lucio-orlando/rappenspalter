import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { Language } from '@rappen/core'
import type { Request } from 'express'

/** Who is looking. Every read asks for one. */
export interface Viewer {
  readonly userId: string
  readonly householdId: string
  /** Names that come from the app are translated for this person. */
  readonly language: Language
}

/** Rules this person may know about and use. */
export const rulesFor = ({ householdId, userId }: Viewer) => ({ householdId, OR: [{ isPrivate: false }, { userId }] })

/** Accounts this person may know about: their own and the joint ones. */
export const accountsOf = ({ householdId, userId }: Viewer) => ({ householdId, OR: [{ ownerId: userId }, { ownerId: null }] })

export type ViewerRequest = Request & { viewer?: Viewer }

export const CurrentViewer = createParamDecorator((_: unknown, context: ExecutionContext): Viewer => {
  const { viewer } = context.switchToHttp().getRequest<ViewerRequest>()
  if (!viewer) throw new Error('Route is public but asks for a viewer')
  return viewer
})
