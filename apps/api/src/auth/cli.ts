// For whoever runs the server, when nothing else helps:
//   node dist/auth/cli.js reset-link <email>           prints a link to choose a new password
//   node dist/auth/cli.js remove-second-step <email>   the next login sets up a new one
import { PrismaService } from '../common/prisma.service.js'
import { newResetLink } from './password-reset.service.js'
import { removeSecondStep } from './second-step.service.js'

const [what, email = ''] = process.argv.slice(2)
const say = (text: string) => void process.stdout.write(`${text}\n`)
const prisma = new PrismaService()
try {
  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, select: { id: true, passwordHash: true } })
  if (!['reset-link', 'remove-second-step'].includes(what ?? '')) throw new Error('Use: reset-link <email> | remove-second-step <email>')
  if (!user?.passwordHash) throw new Error('Nobody with this email has joined.')
  if (what === 'reset-link') say(`This link works once, for 30 minutes:\n${await newResetLink(prisma, user.id)}`)
  else {
    await removeSecondStep(prisma, user.id)
    await prisma.session.deleteMany({ where: { userId: user.id } })
    say('The second step is gone. The next login sets up a new one.')
  }
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'That did not work.'}\n`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
