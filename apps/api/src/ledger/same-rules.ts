import type { CategoryRule } from '@rappen/core'
import type { Tx } from '../common/prisma.service.js'
import type { Prisma } from '../generated/prisma/client.js'

/** Teaching a shop twice leaves the older rule behind. For the person it is one: the same shop and amounts, and both for income or neither. */
export async function sameRules(tx: Tx, id: string): Promise<{ isPrivate: boolean; ruleIds: string[] }> {
  const { isPrivate, userId, merchantId, minAmount, maxAmount, category } = await tx.rule.findUniqueOrThrow({
    where: { id },
    select: { isPrivate: true, userId: true, merchantId: true, minAmount: true, maxAmount: true, category: { select: { kind: true } } },
  })
  const kind = category.kind === 'INCOME' ? 'INCOME' : ({ not: 'INCOME' } as const)
  const same = await tx.rule.findMany({ where: { userId, merchantId, minAmount, maxAmount, category: { kind } }, select: { id: true } })
  return { isPrivate, ruleIds: same.map((r) => r.id) }
}

/** What it takes to use a rule. */
export const ruleSelect = { id: true, merchantId: true, categoryId: true, minAmount: true, maxAmount: true, createdAt: true, category: { select: { kind: true } } } satisfies Prisma.RuleSelect
export const asRule = ({ category, createdAt, ...rule }: Prisma.RuleGetPayload<{ select: typeof ruleSelect }>): CategoryRule => ({ ...rule, isIncome: category.kind === 'INCOME', createdAt: createdAt.toISOString() })
