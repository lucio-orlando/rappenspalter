import { type PipeTransform } from '@nestjs/common'
import { isMonth, isPlainDate, isYear, LARGEST_AMOUNT } from '@rappen/core'
import { z } from 'zod'
import { AppError } from './errors.js'

/** A NUL or half a character cannot be stored. No honest request contains one. */
const isStorable = (value: unknown): boolean => {
  if (typeof value === 'string') return !value.includes('\0') && value.isWellFormed()
  return typeof value !== 'object' || value === null || Object.values(value).every(isStorable)
}

export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}
  transform(value: unknown): T {
    const result = this.schema.safeParse(value)
    if (!result.success || !isStorable(result.data)) throw new AppError('invalid')
    return result.data
  }
}

export const zMonth = z.string().refine(isMonth)
export const zPeriod = z.string().refine((value) => isMonth(value) || isYear(value))
export const zDate = z.string().refine(isPlainDate)
export const zId = z.uuid()
export const zRappen = z.number().int().min(-LARGEST_AMOUNT).max(LARGEST_AMOUNT)
export const MonthPipe = new ZodPipe(zMonth)
export const zKey = z.string().min(1).max(120)
export const zScore = z.union([z.literal(0), z.literal(1), z.literal(2)])
