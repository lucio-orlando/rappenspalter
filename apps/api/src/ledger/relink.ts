import { Injectable } from '@nestjs/common'
import { cardForBill, cleanMerchant, matchTransfers, type CardCoverage, type TransferMatches, type TransferRow } from '@rappen/core'
import type { Tx } from '../common/prisma.service.js'

/**
 * Works out which rows are transfers or covered card bills. Runs after every import and undo,
 * and leaves alone whatever a person has decided.
 */
@Injectable()
export class Relinker {
  async relink(tx: Tx, householdId: string): Promise<void> {
    await this.linkCardBills(tx, householdId)
    const { links } = await this.matches(tx, householdId)
    for (const { outId, inId } of links) {
      await tx.transaction.update({ where: { id: outId }, data: { kind: 'TRANSFER', transferPeerId: inId } })
      await tx.transaction.update({ where: { id: inId }, data: { kind: 'TRANSFER', transferPeerId: outId } })
    }
  }

  /** Only shared rows take part. A match with a private row would tell the partner that it exists. */
  async matches(tx: Tx, householdId: string): Promise<TransferMatches> {
    const rows = await tx.transaction.findMany({
      where: { householdId, kind: 'NORMAL', kindIsManual: false, isCardBill: false, visibility: 'SHARED' },
      select: { id: true, accountId: true, date: true, amount: true, currency: true, rawText: true },
    })
    return matchTransfers(
      rows.map(({ rawText, ...row }): TransferRow => {
        const { category } = cleanMerchant(rawText)
        // Money to a broker can well arrive on an account that is imported here.
        return { ...row, isShop: category !== null && category !== 'invested' }
      }),
    )
  }

  async linkCardBills(tx: Tx, householdId: string) {
    const bills = await tx.transaction.findMany({
      where: { householdId, isCardBill: true, kindIsManual: false },
      select: { id: true, date: true, kind: true, cardAccountId: true, account: { select: { ownerId: true } } },
    })
    if (bills.length === 0) return
    const purchases = await tx.transaction.groupBy({
      by: ['accountId', 'date'],
      where: { householdId, amount: { lt: 0 }, account: { kind: 'CARD' } },
    })
    const cards = await tx.account.findMany({ where: { householdId, kind: 'CARD' }, select: { id: true, ownerId: true } })
    const coverage = cards.map((card): CardCoverage & { ownerId: string | null } => ({
      accountId: card.id,
      ownerId: card.ownerId,
      purchases: purchases.filter((p) => p.accountId === card.id).map((p) => p.date),
    }))
    for (const bill of bills) {
      const possible = coverage.filter((c) => bill.account.ownerId === null || !c.ownerId || c.ownerId === bill.account.ownerId)
      const cardAccountId = cardForBill(bill, possible)
      const kind = cardAccountId ? 'CARD_BILL' : 'NORMAL'
      if (kind !== bill.kind || cardAccountId !== bill.cardAccountId) {
        await tx.transaction.update({ where: { id: bill.id }, data: { kind, cardAccountId } })
      }
    }
  }
}
