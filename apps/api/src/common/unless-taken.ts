import { Prisma } from '../generated/prisma/client.js'
import { AppError } from './errors.js'

/** The database decides, so that two people adding the same name at once cannot both win. */
export async function unlessTaken<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError('name-taken')
    throw error
  }
}
