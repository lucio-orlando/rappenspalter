// For whoever runs the server, when nothing else helps:
//   node dist/auth/cli.js reset-link <email>           prints a link to choose a new password
//   node dist/auth/cli.js remove-second-step <email>   the next login sets up a new one
//   node dist/auth/cli.js events <email>               everything that happened to this login, as far back as it is kept
//   node dist/auth/cli.js empty-place <email> [--yes]  says what would go; with --yes, it goes
//   node dist/auth/cli.js old-codes                    who still has recovery codes from before a new secret
//   node dist/auth/cli.js start-anew --yes             after a break-in: nothing old opens anything, and everybody gets a link
import { PrismaService } from '../common/prisma.service.js'
import { emptyPlace, whatWouldGo } from '../setup/empty-place.js'
import { newResetLink } from './password-reset.service.js'
import { removeSecondStep } from './second-step.service.js'
import { currentSecret, isSealedNow, secretName, unseal } from './secrets.js'
import { startAnew } from './start-anew.js'

const [what, email = '', answer] = process.argv.slice(2)
const say = (text: string) => void process.stdout.write(`${text}\n`)
const prisma = new PrismaService()
/** For everybody together, so without an email. */
async function forAll(): Promise<boolean> {
  if (what === 'old-codes') {
    // Without this, the old secret could go before the app has ever run with the new one.
    const phones = await prisma.user.findMany({ where: { totpKey: { not: null } }, select: { id: true, email: true, totpKey: true } })
    if (phones.some(({ id, totpKey }) => !isSealedNow(totpKey!, id) && unseal(totpKey!, id))) throw new Error('The phones do not fit the new secret yet. First: ./server/rappen start')
    // Neither secret opens these, for example after an old backup. Waiting does not help them.
    for (const { email, totpKey, id } of phones) if (!isSealedNow(totpKey!, id)) say(`${email} (this phone fits no secret any more, afterwards: ./server/rappen remove-second-step ${email})`)
    for (const { name } of await prisma.user.findMany({ where: { recoveryCodes: { some: { secret: { not: secretName(currentSecret()) } } } }, select: { name: true } })) say(name)
  } else if (what === 'start-anew' && email === '--yes') {
    say('Every login, code and phone from before is worthless now. Each person begins with their own link. It works once, for 30 minutes:')
    for (const { name, email: to, link } of await startAnew(prisma)) say(`\n${name} (${to})\n${link}`)
  } else return false
  return true
}
async function forOne() {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, householdId: true, passwordHash: true } })
  if (!['reset-link', 'remove-second-step', 'empty-place', 'events'].includes(what ?? '')) throw new Error('Use: old-codes | start-anew --yes | events <email> | reset-link <email> | remove-second-step <email> | empty-place <email> [--yes]')
  if (!user?.passwordHash) throw new Error('Nobody with this email has joined.')
  if (what === 'reset-link') say(`This link works once, for 30 minutes:\n${await newResetLink(prisma, user.id)}`)
  else if (what === 'events') {
    for (const { at, kind, address, device } of await prisma.loginEvent.findMany({ where: { userId: user.id }, orderBy: { at: 'asc' } })) say(`${at.toISOString()}  ${kind.padEnd(18)} ${address}  ${device}`)
  } else if (what === 'empty-place') {
    if (answer === '--yes') {
      await emptyPlace(prisma, user)
      say('The place is free. The other person can make a new code for it.')
    } else say(await whatWouldGo(prisma, user))
  } else {
    await removeSecondStep(prisma, user.id)
    await prisma.session.deleteMany({ where: { userId: user.id } })
    say('The second step is gone. The next login sets up a new one.')
  }
}
try {
  if (!(await forAll())) await forOne()
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'That did not work.'}\n`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
