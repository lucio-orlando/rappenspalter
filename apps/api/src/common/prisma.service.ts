import { createHash } from 'node:crypto'
import { Injectable, type OnModuleDestroy } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import { type Prisma, PrismaClient } from '../generated/prisma/client.js'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({
      adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL'] }),
      // Query logs and pretty errors would print transaction text.
      log: [],
      errorFormat: 'minimal',
      transactionOptions: { timeout: 60_000, maxWait: 10_000 },
    })
  }

  /** Fewer than there are connections: each turn holds one, and its work needs others. */
  private readonly lines: Promise<unknown>[] = Array.from({ length: 4 }, () => Promise.resolve())

  /**
   * Changes to one household happen one after the other. Most of them read first and then decide,
   * and two people, or one double click, must not both decide on the old state.
   * The line in memory keeps those who wait from using up connections, the row lock covers a second process.
   * Calls cannot be nested: the inner one would wait for the outer one forever.
   */
  exclusively<T>(householdId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    // One household always waits in the same line. With many of them, some share one.
    const line = Number.parseInt(createHash('sha256').update(householdId).digest('hex').slice(0, 8), 16) % this.lines.length
    const result = this.lines[line]!.then(() =>
      this.$transaction(
        async (tx) => {
          await tx.$queryRaw`select id from "Household" where id = ${householdId} for no key update`
          return work(tx)
        },
        // Longer than the changes inside may take, or it would report a failure after they were saved.
        { timeout: 300_000 },
      ),
    )
    this.lines[line] = result.catch(() => undefined)
    return result
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}

export type Tx = Prisma.TransactionClient
