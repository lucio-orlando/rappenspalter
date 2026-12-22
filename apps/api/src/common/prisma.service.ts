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
  async onModuleDestroy() {
    await this.$disconnect()
  }
}

export type Tx = Prisma.TransactionClient
