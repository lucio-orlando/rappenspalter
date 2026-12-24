import { Injectable } from '@nestjs/common'
import { type AccountDto, type RuleDto, shopName } from '@rappen/core'
import { AppError } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import { rulesFor, type Viewer } from '../common/viewer.js'
import { LedgerReader } from '../ledger/ledger.reader.js'
import { sameRules } from '../ledger/same-rules.js'

export interface NewAccountInput {
  name: string
  kind: AccountDto['kind']
  owner: AccountDto['owner']
  iban: string | null
}

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
  ) {}

  async list(viewer: Viewer): Promise<AccountDto[]> {
    const [accounts, lastDates] = await Promise.all([
      this.prisma.account.findMany({
        where: { householdId: viewer.householdId, OR: [{ ownerId: viewer.userId }, { ownerId: null }] },
        select: { id: true, name: true, kind: true, iban: true, currency: true, ownerId: true, csvMapping: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.reader.lastDates(viewer),
    ])
    return accounts.map(({ ownerId, csvMapping, ...a }) => ({
      ...a,
      owner: ownerId ? 'me' : 'both',
      lastDate: lastDates.get(a.id) ?? null,
      hasMapping: csvMapping !== null,
    }))
  }

  async create(viewer: Viewer, input: NewAccountInput): Promise<AccountDto> {
    const iban = input.iban?.replace(/\s/g, '').toUpperCase() || null
    // The partner may already have this account as a private one. Say "invalid", not "taken by".
    if (iban && (await this.prisma.account.count({ where: { householdId: viewer.householdId, iban } }))) throw new AppError('invalid')
    const { id } = await this.prisma.account.create({
      data: {
        householdId: viewer.householdId,
        ownerId: input.owner === 'me' ? viewer.userId : null,
        name: input.name,
        kind: input.kind,
        iban,
        currency: 'CHF',
      },
      select: { id: true },
    })
    return (await this.list(viewer)).find((a) => a.id === id)!
  }

  /** Only while it is empty. Rows go with the import that brought them, never by accident with an account. */
  async remove(id: string): Promise<void> {
    const { count } = await this.prisma.account.deleteMany({ where: { id, transactions: { none: {} } } })
    if (!count) throw new AppError('invalid')
  }

  async rules(viewer: Viewer): Promise<RuleDto[]> {
    const [rules, visible, sorted] = await Promise.all([
      this.prisma.rule.findMany({
        where: rulesFor(viewer),
        select: { id: true, userId: true, merchantId: true, merchant: { select: { name: true } }, categoryId: true, category: { select: { kind: true } }, minAmount: true, maxAmount: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.reader.visibleMerchantIds(viewer),
      this.reader.sortedByRules(viewer),
    ])
    const known = rules.filter((r) => r.userId === viewer.userId || visible.has(r.merchantId))
    // As `sameRules` says it: a newer rule for the same shop and amounts replaces the older ones. The newest comes first.
    const same = Map.groupBy(known, (r) => `${r.merchantId}|${r.minAmount}|${r.maxAmount}|${r.category.kind === 'INCOME'}`)
    return [...same.values()]
      .map(([r, ...older]) => ({
        id: r!.id,
        merchantId: r!.merchantId,
        merchantName: shopName(r!.merchant.name, viewer.language),
        categoryId: r!.categoryId,
        minAmount: r!.minAmount,
        maxAmount: r!.maxAmount,
        mine: r!.userId === viewer.userId,
        rows: [r!, ...older.filter((o) => o.userId === r!.userId)].reduce((sum, o) => sum + (sorted.get(o.id) ?? 0), 0),
      }))
      .sort((a, b) => a.merchantName.localeCompare(b.merchantName))
  }

  /** With the older ones it had replaced, or one of them would be back. */
  async deleteRule(viewer: Viewer, id: string) {
    const { ruleIds } = await sameRules(this.prisma, id)
    await this.prisma.rule.deleteMany({ where: { userId: viewer.userId, id: { in: ruleIds } } })
  }
}
