import { Injectable } from '@nestjs/common'
import { isPlainDate, makeDate, type PlainDate } from '@rappen/core'

/** The only place that knows which day it is. APP_TODAY pins it for tests and screenshots. */
@Injectable()
export class Clock {
  today(): PlainDate {
    const pinned = process.env['APP_TODAY']
    if (pinned && isPlainDate(pinned)) return pinned
    return dayOf(new Date())
  }
}

export const dayOf = (moment: Date): PlainDate => makeDate(moment.getFullYear(), moment.getMonth() + 1, moment.getDate())
