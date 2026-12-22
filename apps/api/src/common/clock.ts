import { Injectable } from '@nestjs/common'
import { isPlainDate, makeDate, type PlainDate } from '@rappen/core'

/** The only place that looks at the time. APP_TODAY pins it for tests and screenshots. */
@Injectable()
export class Clock {
  today(): PlainDate {
    const pinned = process.env['APP_TODAY']
    if (pinned && isPlainDate(pinned)) return pinned
    const now = new Date()
    return makeDate(now.getFullYear(), now.getMonth() + 1, now.getDate())
  }
}
