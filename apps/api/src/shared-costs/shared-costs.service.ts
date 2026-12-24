import { Injectable } from '@nestjs/common'
import { isBetween, isSpending, isSpentPart, type PaidFor, sharedCosts, type SharedCostsDto } from '@rappen/core'
import { Clock } from '../common/clock.js'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { HouseholdService } from '../household/household.service.js'
import { LedgerReader, type RowRecord } from '../ledger/ledger.reader.js'

interface Person {
  id: string
  salary: number | null
  salaryPayments: number
}

export interface RuleBody {
  way: 'half' | 'salary'
  from: string
  /** Left out: stays as it is. */
  eachOwn?: string[] | undefined
}

export interface SettledBody {
  amount: number
  byMe: boolean
  date: string
  /** What the person saw between the two. Left out when one that was removed comes back. */
  balance?: number | undefined
}

/** The one of the two for whom shares are rounded, so that both sides get the same numbers. */
const roundedFor = ([me, partner]: [Person, Person]) => (me.id < partner.id ? me.id : partner.id)

/** The part of the first in what both earn in a year, in permille. Null unless both earn something. */
function salaryPermille(people: [Person, Person]): number | null {
  const [mine, theirs] = people.map((p) => (p.salary ?? 0) * p.salaryPayments) as [number, number]
  if (!(mine > 0 && theirs > 0)) return null
  const first = people[0].id === roundedFor(people)
  const rounded = Math.round((1000 * (first ? mine : theirs)) / (mine + theirs))
  return first ? rounded : 1000 - rounded
}

/** A whole percent of the viewer's. Rounded for one of the two, so that both screens add up to 100. */
function percent(permille: number, of: string, people: [Person, Person]): number {
  const first = roundedFor(people)
  const rounded = Math.round((of === first ? permille : 1000 - permille) / 10)
  return people[0].id === first ? rounded : 100 - rounded
}

const OFF: SharedCostsDto = { rule: null, since: null, salaryPercent: null, balance: 0, owed: { shared: 0, only: 0 }, months: [], settled: [], eachOwn: [] }

/** Who paid what. Made of shared rows only, so it is the same for both, seen from two sides. */
@Injectable()
export class SharedCostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly household: HouseholdService,
    private readonly clock: Clock,
  ) {}

  /** The viewer first. Null in a household of one, where there is nothing between two. */
  private async people({ householdId, userId }: Viewer): Promise<[Person, Person] | null> {
    const users = await this.prisma.user.findMany({ where: { householdId }, select: { id: true, salary: true, salaryPayments: true } })
    const me = users.find((u) => u.id === userId)
    const partner = users.find((u) => u.id !== userId)
    return me && partner ? [me, partner] : null
  }

  private async two(viewer: Viewer): Promise<[Person, Person]> {
    const people = await this.people(viewer)
    if (!people) throw new AppError('invalid')
    return people
  }

  async get(viewer: Viewer): Promise<SharedCostsDto> {
    const { householdId } = viewer
    const people = await this.people(viewer)
    if (!people) return OFF
    const [me, partner] = people
    const salary = salaryPermille(people)
    const salaryPercent = salary === null ? null : percent(salary, me.id, people)
    const rules = await this.prisma.shareRule.findMany({ where: { householdId }, orderBy: { from: 'asc' } })
    const latest = rules.at(-1)
    if (!latest) return { ...OFF, salaryPercent }

    const [view, accounts, settlements, own] = await Promise.all([
      this.household.view(viewer),
      this.prisma.account.findMany({ where: { householdId }, select: { id: true, ownerId: true } }),
      this.prisma.settlement.findMany({ where: { householdId }, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }] }),
      this.prisma.category.findMany({ where: { householdId, eachOwn: true }, select: { id: true }, orderBy: { position: 'asc' } }),
    ])
    const eachOwn = own.map((c) => c.id)
    const { balance, owed, months } = sharedCosts({
      rows: view.rows,
      categories: view.categories.map((c) => ({ ...c, eachOwn: eachOwn.includes(c.id) })),
      ownerOf: new Map(accounts.map((a) => [a.id, a.ownerId])),
      people: [me.id, partner.id],
      rules,
      settlements,
    })
    return {
      rule: { way: latest.way === 'HALF' ? 'half' : 'salary', from: latest.from, myPercent: percent(latest.permille, latest.userId, people) },
      since: rules[0]!.from,
      salaryPercent,
      balance,
      owed,
      months: months.map(({ month, paid, joint }) => ({ month, me: paid[0], partner: paid[1], joint })),
      settled: settlements.map(({ id, date, amount, fromUserId }) => ({ id, date, amount, byMe: fromUserId === me.id })),
      eachOwn,
    }
  }

  async choose(viewer: Viewer, { way, from, eachOwn }: RuleBody): Promise<void> {
    const { householdId, userId } = viewer
    const own = eachOwn && (await this.mainSpending(householdId, eachOwn))
    const people = await this.two(viewer)
    // Stored as a number with its first day, so that a raise does not rewrite what is past.
    const permille = way === 'half' ? 500 : salaryPermille(people)
    if (from > this.clock.today() || permille === null) throw new AppError('invalid')
    await this.prisma.$transaction([
      this.prisma.shareRule.deleteMany({ where: { householdId, from: { gte: from } } }),
      this.prisma.shareRule.create({ data: { householdId, from, way: way === 'half' ? 'HALF' : 'SALARY', userId, permille }, select: { id: true } }),
      ...(own ? this.setEachOwn(householdId, own) : []),
    ])
  }

  async changeEachOwn(viewer: Viewer, ids: string[]): Promise<void> {
    const { householdId } = viewer
    const own = await this.mainSpending(householdId, ids)
    await this.two(viewer)
    if (!(await this.prisma.shareRule.count({ where: { householdId } }))) throw new AppError('invalid')
    await this.prisma.$transaction(this.setEachOwn(householdId, own))
  }

  /** The ids once each. Only main categories of spending, and only the household's own. */
  private async mainSpending(householdId: string, given: string[]): Promise<string[]> {
    const ids = [...new Set(given)]
    const found = await this.prisma.category.findMany({ where: { householdId, id: { in: ids } }, select: { parentId: true, kind: true } })
    if (found.length !== ids.length) throw notFound()
    if (found.some((c) => c.parentId || !isSpending(c))) throw new AppError('invalid')
    return ids
  }

  /** One set for all time: unlike the share it has no history, so a change also counts for the days before. */
  private setEachOwn(householdId: string, ids: string[]) {
    return [
      this.prisma.category.updateMany({ where: { householdId }, data: { eachOwn: false } }),
      this.prisma.category.updateMany({ where: { householdId, id: { in: ids } }, data: { eachOwn: true } }),
    ]
  }

  /** Forgets the ways and what was settled. What rows say about who they were for stays. */
  async switchOff(viewer: Viewer): Promise<void> {
    const { householdId } = viewer
    await this.two(viewer)
    await this.prisma.$transaction([
      this.prisma.shareRule.deleteMany({ where: { householdId } }),
      this.prisma.settlement.deleteMany({ where: { householdId } }),
      this.prisma.category.updateMany({ where: { householdId }, data: { eachOwn: false } }),
    ])
  }

  /** Only while the first choice is all there is. What the partner entered since is not taken along. */
  async undoFirst(viewer: Viewer, { way, from, eachOwn = [] }: RuleBody): Promise<void> {
    const { householdId, userId } = viewer
    const own = await this.mainSpending(householdId, eachOwn)
    const [rules, settled, now] = await Promise.all([
      this.prisma.shareRule.findMany({ where: { householdId } }),
      this.prisma.settlement.count({ where: { householdId } }),
      this.prisma.category.findMany({ where: { householdId, eachOwn: true }, select: { id: true } }),
    ])
    const [first, ...later] = rules
    const same = first?.userId === userId && first.from === from && first.way === (way === 'half' ? 'HALF' : 'SALARY')
    if (!same || later.length || settled || now.length !== own.length || now.some((c) => !own.includes(c.id))) throw new AppError('too-late-to-undo')
    await this.switchOff(viewer)
  }

  /** Who rows were for, between the two. Null leaves it to their category again. */
  async setPaidFor(viewer: Viewer, ids: string[], paidFor: PaidFor | null): Promise<void> {
    const rows = await this.reader.known(viewer, ids)
    const { householdId } = viewer
    const [categories, first, people] = await Promise.all([
      this.prisma.category.findMany({ where: { householdId }, select: { id: true, kind: true } }),
      this.firstDay(householdId),
      this.people(viewer),
    ])
    const byId = new Map(categories.map((c) => [c.id, c]))
    // Only where it changes something. An answer from before the first day was moved can still be taken back.
    const counted = ({ visibility, account: { ownerId }, date, kind, splits, paidFor: answer }: RowRecord) =>
      isBetween({ visibility, ownerId, date: answer && first ? first : date }, first) && kind === 'NORMAL' && splits.some((s) => isSpentPart(s, byId))
    if (!people || !rows.every(counted)) throw new AppError('invalid')
    await this.prisma.transaction.updateMany({ where: { id: { in: ids } }, data: { paidFor } })
  }

  private async firstDay(householdId: string): Promise<string | null> {
    return (await this.prisma.shareRule.findFirst({ where: { householdId }, orderBy: { from: 'asc' }, select: { from: true } }))?.from ?? null
  }

  async settle(viewer: Viewer, { amount, byMe, date, balance }: SettledBody): Promise<{ id: string }> {
    const { householdId } = viewer
    const [me, partner] = await this.two(viewer)
    const first = await this.firstDay(householdId)
    if (!first || date < first || date > this.clock.today()) throw new AppError('invalid')
    // Both may note the same payment, or one of them twice.
    if (balance !== undefined && (await this.get(viewer)).balance !== balance) throw new AppError('balance-changed')
    return this.prisma.settlement.create({ data: { householdId, date, amount, fromUserId: byMe ? me.id : partner.id }, select: { id: true } })
  }

  async unsettle(viewer: Viewer, id: string): Promise<void> {
    await this.two(viewer)
    await this.prisma.settlement.delete({ where: { id }, select: { id: true } })
  }
}
