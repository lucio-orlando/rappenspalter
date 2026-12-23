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

  private readonly lines = new Map<string, Promise<unknown>>()

  /**
   * Changes to one household happen one after the other. Most of them read first and then decide,
   * and two people, or one double click, must not both decide on the old state.
   * The line in memory keeps those who wait from using up connections, the row lock covers a second process.
   * Calls cannot be nested: the inner one would wait for the outer one forever.
   */
  exclusively<T>(householdId: string, work: (tx: Tx) => Promise<T>): Promise<T> {
    const turn = async () =>
      this.$transaction(async (tx) => {
        await tx.$queryRaw`select id from "Household" where id = ${householdId} for no key update`
        return work(tx)
      })
    const result = (this.lines.get(householdId) ?? Promise.resolve()).then(turn)
    const settled = result.catch(() => undefined).then(() => void (this.lines.get(householdId) === settled && this.lines.delete(householdId)))
    this.lines.set(householdId, settled)
    return result
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}

export type Tx = Prisma.TransactionClient
