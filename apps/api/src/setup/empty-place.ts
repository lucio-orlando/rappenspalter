import type { PrismaService, Tx } from '../common/prisma.service.js'

interface Person { id: string; householdId: string }

/** Everything of this person that would be left for whoever comes next: own accounts, and what they brought into the shared ones. */
const theirRows = (id: string) => ({ OR: [{ account: { ownerId: id } }, { importBatch: { userId: id } }] })

async function refuseTheOnlyOne(prisma: PrismaService | Tx, { id, householdId }: Person) {
  const others = await prisma.user.count({ where: { householdId, id: { not: id }, passwordHash: { not: null } } })
  if (!others) throw new Error('This is the only person who lives here. Nothing was changed.')
}

/** For the question before it happens. Counts only: names and amounts are nobody's business here. */
export async function whatWouldGo(prisma: PrismaService, person: Person): Promise<string> {
  await refuseTheOnlyOne(prisma, person)
  const { id: userId } = person
  const [accounts, rows, files, rules, checkIns] = await Promise.all([
    prisma.account.count({ where: { ownerId: userId } }),
    // eslint-disable-next-line no-restricted-syntax -- a number for whoever runs the server, who can read everything anyway
    prisma.transaction.count({ where: theirRows(userId) }),
    prisma.importBatch.count({ where: { userId } }),
    prisma.rule.count({ where: { userId } }), prisma.checkIn.count({ where: { userId } }),
  ])
  const some = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
  return [
    'This empties the place of this person for good. What goes:',
    '- email, password, phone, recovery codes, and every login',
    `- ${some(accounts, 'account')} of their own, ${some(rows, 'row')} from ${some(files, 'file')}, also those in shared accounts`,
    `- ${some(rules, 'rule')} they taught the app, and ${some(checkIns, 'check-in')} with the answers`,
    'What stays: everything of the other person, and what this person changed in shared things, such as categories, names and goals.',
  ].join('\n')
}

/**
 * Nothing private may be left behind, whether the person was a stranger or not: the next one takes over the same row.
 * The name stays, because the other person chose it.
 */
export async function emptyPlace(prisma: PrismaService, person: Person): Promise<void> {
  const { id: userId, householdId } = person
  await prisma.exclusively(householdId, async (tx) => {
    await refuseTheOnlyOne(tx, person)
    const mine = { where: { userId } }
    await tx.session.deleteMany(mine)
    await tx.recoveryCode.deleteMany(mine)
    await tx.passwordReset.deleteMany(mine)
    await tx.loginEvent.deleteMany(mine)
    await tx.rating.deleteMany(mine)
    await tx.checkIn.deleteMany(mine)
    // The other half of a transfer goes back to being an ordinary row, as when an import is undone.
    await tx.transaction.updateMany({ where: { transferPeer: theirRows(userId) }, data: { kind: 'NORMAL', kindIsManual: false, transferPeerId: null } })
    await tx.transaction.deleteMany({ where: theirRows(userId) })
    // Also files of the other person in an account of this one: there should be none, but one would stop everything.
    await tx.importBatch.deleteMany({ where: { OR: [{ userId }, { account: { ownerId: userId } }] } })
    await tx.rule.deleteMany(mine)
    await tx.account.deleteMany({ where: { ownerId: userId } })
    await tx.user.update({
      where: { id: userId },
      data: {
        email: null, passwordHash: null, passwordMark: null, inviteHash: null, inviteExpires: null, totpKey: null, totpLast: null, totpNext: null, totpNextUntil: null,
        salary: null, salaryPayments: 12, language: 'en', setupStep: 'accounts', setupDone: false,
      },
    })
  })
}
