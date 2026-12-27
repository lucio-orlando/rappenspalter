import { Injectable, Logger, type OnModuleInit } from '@nestjs/common'
import { PrismaService } from '../common/prisma.service.js'
import { currentSecret, previousSecret, seal, secretName, unseal } from './secrets.js'

/** SESSION_SECRET was replaced, and SESSION_SECRET_PREVIOUS still says what it was. Runs at every start, before anybody can log in. */
@Injectable()
export class SecretChange implements OnModuleInit {
  private readonly log = new Logger('Secret')
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    // Codes from before the app wrote this down were made with the secret that was in use then.
    await this.prisma.recoveryCode.updateMany({ where: { secret: null }, data: { secret: secretName(previousSecret() ?? currentSecret()) } })
    if (!previousSecret()) return
    for (const { id, totpKey, totpNext } of await this.prisma.user.findMany({ where: { OR: [{ totpKey: { not: null } }, { totpNext: { not: null } }] }, select: { id: true, totpKey: true, totpNext: true } })) {
      // Only if nobody changes the phone meanwhile.
      await this.prisma.user.updateMany({ where: { id, totpKey, totpNext }, data: { totpKey: this.again(totpKey, id), totpNext: this.again(totpNext, id) } })
    }
  }

  private again(sealed: string | null, owner: string) {
    const key = sealed && unseal(sealed, owner)
    if (sealed && !key) this.log.error('The key of a phone fits neither secret. That person needs a new second step.')
    return key ? seal(key, owner) : sealed
  }
}
