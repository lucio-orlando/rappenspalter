import { randomUUID } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import { type CategoryDto, type CategoryKey, type CategoryKind, shownName, standardCategories, storedName } from '@rappen/core'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { Prisma } from '../generated/prisma/client.js'

const select = { id: true, key: true, name: true, kind: true, parentId: true, hidden: true, limit: true } satisfies Prisma.CategorySelect

export type NewCategory = { name: string; parentId: string } | { name: string; parentId: null; kind: 'FIXED' | 'FLEXIBLE' }

/** New rows are not sorted into a hidden category, nor into the parts of one. */
export const OFFERED = { hidden: false, OR: [{ parentId: null }, { parent: { is: { hidden: false } } }] } satisfies Prisma.CategoryWhereInput

/** Every household starts with the whole tree: the mains, then what belongs under them. Their ids by key. */
export async function createStandardCategories(tx: Prisma.TransactionClient, householdId: string): Promise<Map<CategoryKey, string>> {
  const ids = new Map<string, string>()
  for (const main of [true, false]) {
    const made = await tx.category.createManyAndReturn({
      data: standardCategories.filter((c) => !c.parentKey === main).map(({ parentKey, ...c }) => ({ ...c, householdId, parentId: parentKey && ids.get(parentKey)! })),
      select: { id: true, key: true },
    })
    for (const { id, key } of made) ids.set(key, id)
  }
  return ids as Map<CategoryKey, string>
}

/** Shared by both people, like the totals that are made of them. */
@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** The only place where categories are read for people, so the only one where their names are translated. */
  async list(viewer: Viewer): Promise<CategoryDto[]> {
    const categories = await this.prisma.category.findMany({ where: { householdId: viewer.householdId }, select, orderBy: [{ position: 'asc' }, { name: 'asc' }] })
    return categories.map((c) => ({ ...c, name: shownName(c, viewer.language) }))
  }

  /** Before something is put into them. */
  async check({ householdId }: Viewer, ids: (string | null)[]): Promise<void> {
    const wanted = [...new Set(ids.filter((id) => id !== null))]
    const found = await this.prisma.category.count({ where: { householdId, id: { in: wanted } } })
    if (found !== wanted.length) throw notFound()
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
    const name = storedName({ ...input, key: 'own-' }, language)
    await this.checkName({ householdId, language }, input.parentId, input.name)
    const { _max } = await this.prisma.category.aggregate({ where: { householdId }, _max: { position: true } })
    const made = await this.unlessTaken(
      this.prisma.category.create({
        data: { householdId, key: `own-${randomUUID()}`, name, kind, parentId: input.parentId, position: (_max.position ?? 0) + 1 },
        select,
      }),
    )
    return { ...made, name: shownName(made, language) }
  }

  async rename({ householdId, language }: Viewer, id: string, name: string): Promise<void> {
    const now = await this.prisma.category.findUniqueOrThrow({ where: { id }, select: { key: true, name: true, kind: true, parentId: true } })
    // Saved as it reads, it keeps what is stored.
    if (name === shownName(now, language)) return
    const siblings = await this.checkName({ householdId, language }, now.parentId, name, id)
    let stored = storedName({ ...now, name }, language)
    // Where one of theirs has the English name, what they typed is kept as it is.
    if (siblings.some((c) => c.id !== id && c.name.toLowerCase() === stored.toLowerCase())) stored = name
    await this.unlessTaken(this.prisma.category.update({ where: { id }, data: { name: stored }, select: { id: true } }))
  }

  /** On its own, so that hiding never writes back a name that the partner has changed since. */
  async setHidden(id: string, hidden: boolean): Promise<void> {
    const { kind, parentId } = await this.prisma.category.findUniqueOrThrow({ where: { id }, select: { kind: true, parentId: true } })
    // There is only one of each, and the totals need them.
    if (hidden && !parentId && (kind === 'INCOME' || kind === 'INVESTED')) throw new AppError('invalid')
    // In a hidden one it would still not be offered, so that one is shown with it.
    await this.prisma.category.updateMany({ where: { id: { in: hidden || !parentId ? [id] : [id, parentId] } }, data: { hidden } })
  }

  /** All or none. Only where one can hold back: nobody does that on rent halfway through the month. */
  async setLimits(viewer: Viewer, limits: { id: string; amount: number | null }[]): Promise<void> {
    await this.check(viewer, limits.map((l) => l.id))
    await this.prisma.$transaction(async (tx) => {
      for (const { id, amount } of limits) {
        const { count } = await tx.category.updateMany({ where: { id, householdId: viewer.householdId, kind: 'FLEXIBLE', parentId: null }, data: { limit: amount } })
        if (!count) throw new AppError('invalid')
      }
    })
  }

  /** The database only knows what is stored. Somebody who reads German must not get a second "Strom" next to "Electricity". */
  private async checkName({ householdId, language }: Pick<Viewer, 'householdId' | 'language'>, parentId: string | null, name: string, self?: string) {
    const there = await this.prisma.category.findMany({ where: { householdId, parentId }, select: { id: true, key: true, name: true, parentId: true } })
    if (there.some((c) => c.id !== self && shownName(c, language).toLowerCase() === name.toLowerCase())) throw new AppError('name-taken')
    return there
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
