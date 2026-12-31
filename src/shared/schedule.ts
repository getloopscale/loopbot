import type { BotRoutineSchedule } from 'loopzero-ui'

export const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** The five-field cron expression the scheduler runs. */
export function toCron(schedule: BotRoutineSchedule): string {
  if (schedule.kind === 'hourly') return '0 * * * *'
  const [hour, minute] = schedule.time.split(':').map(Number)
  const at = `${minute} ${hour} * *`
  switch (schedule.kind) {
    case 'daily':
      return `${at} *`
    case 'weekdays':
      return `${at} 1-5`
    case 'weekly':
      return `${at} ${schedule.weekday}`
  }
}

/** A schedule a bot made, as a person reads it: a cron expression, or the framework's `@every` and `@at`. */
export function cronInWords(cron: string, timezone: string): string {
  const every = /^@every (\d+)([smhd])$/.exec(cron) ?? /^(?:\*|\*\/(\d+)) \* \* \* \*$/.exec(cron)
  if (every !== null) {
    const [, count = '1', unit = 'm'] = every
    const name = { s: 'second', m: 'minute', h: 'hour', d: 'day' }[unit] ?? 'minute'
    return count === '1' ? `Every ${name}` : `Every ${count} ${name}s`
  }
  if (cron.startsWith('@at ')) {
    const when = new Date(cron.slice(4))
    const at = { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone } as const
    return `Once, ${new Intl.DateTimeFormat('en', at).format(when)}`
  }
  const [minute = '', hour = '', day, month, weekday = ''] = cron.split(' ')
  if (day !== '*' || month !== '*' || !/^\d+$/.test(minute)) return cron
  if (hour === '*') return minute === '0' ? 'Every hour' : `Every hour, ${minute} minutes past`
  if (!/^\d+$/.test(hour)) return cron
  const time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`
  if (weekday === '*') return inWords({ kind: 'daily', time })
  if (weekday === '1-5') return inWords({ kind: 'weekdays', time })
  const named = DAYS[Number(weekday) % 7]
  return named === undefined ? cron : `Every ${named} at ${time}`
}

/** The same schedule as a person reads it. */
export function inWords(schedule: BotRoutineSchedule): string {
  switch (schedule.kind) {
    case 'hourly':
      return 'Every hour'
    case 'daily':
      return `Every day at ${schedule.time}`
    case 'weekdays':
      return `Every weekday at ${schedule.time}`
    case 'weekly':
      return `Every ${DAYS[schedule.weekday]} at ${schedule.time}`
  }
}
