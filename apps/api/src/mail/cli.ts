// ./server/rappen test-mail you@example.ch
import { PrismaService } from '../common/prisma.service.js'
import { problemsWithSettings } from '../common/settings.js'
import { testMail } from './test-mail.js'

const prisma = new PrismaService()
try {
  const problems = problemsWithSettings()
  if (problems.length) throw new Error(`The settings are not right yet:\n- ${problems.join('\n- ')}`)
  process.stdout.write(`${await testMail(prisma, process.argv[2] ?? '')}\n`)
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'That did not work.'}\n`)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
