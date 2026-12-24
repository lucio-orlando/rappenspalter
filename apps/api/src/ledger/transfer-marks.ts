import { Injectable } from '@nestjs/common'
import { AppError, notFound } from '../common/errors.js'
import { PrismaService } from '../common/prisma.service.js'
import type { Viewer } from '../common/viewer.js'
import { LedgerReader } from './ledger.reader.js'
import { Relinker } from './relink.js'

/** What a person says about money that only moved between accounts. Matching leaves those rows alone from then on. */
@Injectable()
export class TransferMarks {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reader: LedgerReader,
    private readonly relinker: Relinker,
  ) {}

  /** Two rows, one movement between your accounts. */
  async link(viewer: Viewer, id: string, peerId: string): Promise<void> {
    const rows = await this.reader.known(viewer, [id, peerId])
    const [a, b] = rows
    if (!b || a!.accountId === b.accountId || a!.amount !== -b.amount) throw new AppError('invalid')
    if (rows.some((r) => r.kind !== 'NORMAL' || r.visibility !== 'SHARED')) throw new AppError('invalid')
    await this.prisma.$transaction([
      this.prisma.transaction.update({ where: { id: a!.id }, data: { kind: 'TRANSFER', kindIsManual: true, transferPeerId: b.id } }),
      this.prisma.transaction.update({ where: { id: b.id }, data: { kind: 'TRANSFER', kindIsManual: true, transferPeerId: a!.id } }),
    ])
  }

  /** Money that moved to or from an account of yours that is not imported here. */
  async mark(viewer: Viewer, ids: string[], paysCard = false): Promise<void> {
    const rows = await this.reader.known(viewer, ids)
    if (rows.some((r) => r.kind !== 'NORMAL' || r.visibility !== 'SHARED')) throw new AppError('invalid')
    // Then the partner no longer sees it, so only its owner can say so.
    if (paysCard && rows.some((r) => r.account.ownerId !== viewer.userId)) throw notFound()
    if (paysCard && rows.some((r) => r.amount > 0 || r.account.kind === 'CARD')) throw new AppError('invalid')
    await this.prisma.transaction.updateMany({ where: { id: { in: ids } }, data: { kind: paysCard ? 'CARD_BILL' : 'TRANSFER', kindIsManual: true } })
  }

  /** Back to an ordinary row. Matching leaves it alone from now on, unless this only undoes a link. */
  async unmark(viewer: Viewer, ids: string[], askAgain = false): Promise<void> {
    const rows = await this.reader.known(viewer, ids)
    if (rows.some((r) => r.kind === 'CARD_BILL' && !r.kindIsManual)) throw new AppError('invalid')
    const peers = await this.reader.peerIds(ids)
    if (peers.length && !(await this.reader.canSee(viewer, peers))) throw notFound()
    await this.prisma.$transaction(async (tx) => {
      const where = { id: { in: [...ids, ...peers] } }
      await tx.transaction.updateMany({ where, data: { kind: 'NORMAL', kindIsManual: !askAgain, transferPeerId: null } })
      // A card bill is never settled for good: once the card is imported, the bill must stop counting.
      await tx.transaction.updateMany({ where: { ...where, isCardBill: true }, data: { kindIsManual: false } })
      await this.relinker.linkCardBills(tx, viewer.householdId)
    })
  }
}
