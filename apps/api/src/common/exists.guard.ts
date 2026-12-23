import { type CanActivate, type ExecutionContext, Injectable, mixin, type Type } from '@nestjs/common'
import { z } from 'zod'
import { notFound } from './errors.js'
import { PrismaService } from './prisma.service.js'
import type { Viewer, ViewerRequest } from './viewer.js'
import { LedgerReader } from '../ledger/ledger.reader.js'

const LOOKUPS = {
  transaction: (_: PrismaService, reader: LedgerReader, viewer: Viewer, id: string) => reader.canSee(viewer, [id]),
  account: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.account.count({ where: { id, householdId: viewer.householdId, OR: [{ ownerId: viewer.userId }, { ownerId: null }] } }),
  batch: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.importBatch.count({ where: { id, userId: viewer.userId, undoneAt: null } }),
  contract: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.contract.count({ where: { id, householdId: viewer.householdId } }),
  experiment: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.experiment.count({ where: { id, householdId: viewer.householdId, status: { not: 'DECLINED' } } }),
  scenario: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.scenario.count({ where: { id, householdId: viewer.householdId } }),
  goal: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.savingsGoal.count({ where: { id, householdId: viewer.householdId } }),
  settlement: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.settlement.count({ where: { id, householdId: viewer.householdId } }),
  tag: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.tag.count({ where: { id, householdId: viewer.householdId } }),
  category: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.category.count({ where: { id, householdId: viewer.householdId } }),
  rule: (prisma: PrismaService, _: LedgerReader, viewer: Viewer, id: string) =>
    prisma.rule.count({ where: { id, userId: viewer.userId } }),
} as const

/** 404 before the handler runs, whether the thing is missing or simply not yours to see. */
export function Exists(what: keyof typeof LOOKUPS, param = 'id'): Type<CanActivate> {
  @Injectable()
  class ExistsGuard implements CanActivate {
    constructor(
      readonly prisma: PrismaService,
      readonly reader: LedgerReader,
    ) {}
    async canActivate(context: ExecutionContext) {
      const request = context.switchToHttp().getRequest<ViewerRequest>()
      const id = request.params[param]
      if (!request.viewer || !z.uuid().safeParse(id).success) throw notFound()
      if (!(await LOOKUPS[what](this.prisma, this.reader, request.viewer, id as string))) throw notFound()
      return true
    }
  }
  return mixin(ExistsGuard)
}
