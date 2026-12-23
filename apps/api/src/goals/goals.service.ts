import { Injectable } from '@nestjs/common'
import { type GoalDto, type GoalInput, monthOf, shiftMonth } from '@rappen/core'
import { Clock } from '../common/clock.js'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'

const YEARS_AHEAD = 50
const SHOWN = { id: true, name: true, amount: true, saved: true, month: true } as const

/** `restore` is an undo: it puts back what was there, also a month that has passed since. */
export type GoalBody = GoalInput & { restore?: true }

/** Both see and change them, like the plan. */
@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  list({ householdId }: Viewer): Promise<GoalDto[]> {
    return this.prisma.savingsGoal.findMany({ where: { householdId }, select: SHOWN, orderBy: [{ month: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] })
  }

  async create({ householdId }: Viewer, { restore, ...goal }: GoalBody): Promise<void> {
    if (!restore) this.mustBeAhead(goal.month)
    await this.prisma.savingsGoal.create({ data: { householdId, ...goal }, select: { id: true } })
  }

  async change(id: string, { restore, ...goal }: GoalBody): Promise<void> {
    const before = await this.prisma.savingsGoal.findUniqueOrThrow({ where: { id }, select: { month: true } })
    // A month that has passed may stay, so that what is put aside can still be changed.
    if (!restore && goal.month !== before.month) this.mustBeAhead(goal.month)
    await this.prisma.savingsGoal.update({ where: { id }, data: goal, select: { id: true } })
  }

  async remove(id: string): Promise<void> {
    await this.prisma.savingsGoal.delete({ where: { id }, select: { id: true } })
  }

  private mustBeAhead(month: string) {
    const now = monthOf(this.clock.today())
    if (month < now || month > shiftMonth(now, YEARS_AHEAD * 12)) throw new AppError('invalid')
  }
}
