import { randomUUID } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { type CategoryDto, type CategoryKind, shownName, storedName } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { Prisma } from '../generated/prisma/client.js'

const select = { id: true, key: true, name: true, kind: true, parentId: true, hidden: true, limit: true } satisfies Prisma.CategorySelect

export type NewCategory = { name: string; parentId: string } | { name: string; parentId: null; kind: 'FIXED' | 'FLEXIBLE' }

/** New rows are not sorted into a hidden category, nor into the parts of one. */
export const OFFERED = { hidden: false, OR: [{ parentId: null }, { parent: { is: { hidden: false } } }] } satisfies Prisma.CategoryWhereInput

/** Shared by both people, like the totals that are made of them. */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The only place where categories are read for people, so the only one where their names are translated. */
  async list(viewer: Viewer): Promise<CategoryDto[]> {
    const categories = await this.prisma.category.findMany({ where: { householdId: viewer.householdId }, select, orderBy: [{ position: 'asc' }, { name: 'asc' }] })
    return categories.map((c) => ({ ...c, name: shownName(c, viewer.language) }))
  }

  async create({ householdId, language }: Viewer, input: NewCategory): Promise<CategoryDto> {
    let kind: CategoryKind
    if (input.parentId === null) kind = input.kind
    else {
      const parent = await this.prisma.category.findFirst({ where: { id: input.parentId, householdId }, select: { kind: true, parentId: true } })
      if (!parent) throw notFound()
      if (parent.parentId) throw new AppError('invalid')
      kind = parent.kind
    }
    const { _max } = await this.prisma.category.aggregate({ where: { householdId }, _max: { position: true } })
    const made = await this.unlessTaken(
      this.prisma.category.create({
        data: { householdId, key: `own-${randomUUID()}`, name: storedName(input, language), kind, parentId: input.parentId, position: (_max.position ?? 0) + 1 },
        select,
      }),
    )
    return { ...made, name: shownName(made, language) }
  }

  async change({ language }: Viewer, id: string, { name, hidden }: { name: string; hidden: boolean }): Promise<void> {
    const { kind, parentId } = await this.prisma.category.findUniqueOrThrow({ where: { id }, select: { kind: true, parentId: true } })
    // There is only one of each, and the totals need them.
    if (hidden && !parentId && (kind === 'INCOME' || kind === 'INVESTED')) throw new AppError('invalid')
    await this.unlessTaken(this.prisma.category.update({ where: { id }, data: { name: storedName({ name, parentId }, language), hidden }, select: { id: true } }))
  }

  /** Only where one can hold back: nobody does that on rent halfway through the month. */
  async setLimit({ householdId }: Viewer, id: string, limit: number | null): Promise<void> {
    const { count } = await this.prisma.category.updateMany({ where: { id, householdId, kind: 'FLEXIBLE', parentId: null }, data: { limit } })
    if (!count) throw new AppError('invalid')
  }

  /** The database decides, so that two people adding the same name at once cannot both win. */
  private async unlessTaken<T>(work: Promise<T>): Promise<T> {
    try {
      return await work
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError('name-taken')
      throw error
    }
  }
}
