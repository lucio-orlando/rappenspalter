import type { PrismaService } from '../common/prisma.service.js'
import { newResetLink } from './password-reset.service.js'
import { hashPassword, newPassword } from './passwords.js'
import { newToken } from './secrets.js'

/**
 * After a break-in: nothing that somebody may have copied opens anything any more. The money and what happened stay.
 * Gives back a link for each person, for a new password. The second step comes after it.
 */
export async function startAnew(prisma: PrismaService): Promise<{ name: string; email: string; link: string }[]> {
  // Nobody knows these passwords. Empty would mean that the place is free for somebody with a code.
  const people = await prisma.user.findMany({ where: { passwordHash: { not: null } }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' } })
  const hashes = await Promise.all(people.map(() => hashPassword(newToken())))
  await prisma.$transaction([
    ...people.map(({ id }, i) => prisma.user.update({ where: { id }, data: newPassword(hashes[i]!) })),
    prisma.user.updateMany({ data: { inviteHash: null, inviteExpires: null, totpKey: null, totpLast: null, totpNext: null, totpNextUntil: null } }),
    prisma.session.deleteMany(),
    prisma.passwordReset.deleteMany(),
    prisma.recoveryCode.deleteMany(),
    prisma.loginTries.deleteMany(),
  ])
  const links = []
  for (const { id, name, email } of people) links.push({ name, email: email ?? '', link: await newResetLink(prisma, id) })
  return links
}
