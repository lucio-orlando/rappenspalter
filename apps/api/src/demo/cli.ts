import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from '../app.module.js'
import { Clock } from '../common/clock.js'
import { PrismaService } from '../common/prisma.service.js'
import { seedExtremes } from './extremes.js'
import { clearAll, seedDemo, writeSamples } from './seed.js'

// node dist/demo/cli.js [--reset] [--both-open] [--extremes] [--samples <directory>]
const flags = process.argv.slice(2)
if (process.env['DEMO_MODE'] !== 'true') throw new Error('Demo data only goes into a demo: set DEMO_MODE=true')
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] })
const prisma = app.get(PrismaService)
if (flags.includes('--reset')) await clearAll(prisma)
if ((await prisma.household.count()) === 0) {
  await seedDemo(app, { marcoIsDone: !flags.includes('--both-open') })
  if (flags.includes('--extremes')) await seedExtremes(app)
  const samples = flags.indexOf('--samples')
  if (samples >= 0) await writeSamples(flags[samples + 1]!, app.get(Clock).today())
  process.stdout.write('seeded\n')
} else process.stdout.write('kept\n')
await app.close()
