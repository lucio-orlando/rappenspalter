import { type PipeTransform } from '@nestjs/common'
import { isMonth, isPlainDate } from '@rappen/core'
import { z } from 'zod'
import { AppError } from './errors.js'

export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}
  transform(value: unknown): T {
    const result = this.schema.safeParse(value)
    if (!result.success) throw new AppError('invalid')
    return result.data
  }
}

export const zMonth = z.string().refine(isMonth)
export const zDate = z.string().refine(isPlainDate)
export const zId = z.uuid()
export const zRappen = z.number().int().min(-2_000_000_000).max(2_000_000_000)
export const MonthPipe = new ZodPipe(zMonth)
export const zKey = z.string().min(1).max(120)
export const zScore = z.union([z.literal(0), z.literal(1), z.literal(2)])
