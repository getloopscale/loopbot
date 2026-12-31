/** On 24 hours, as the routines write theirs: "Every weekday at 16:00". */
const time = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })

/** The hour for something from today, the date for anything older. */
export function shortTime(iso: string | undefined, now: Date = new Date()): string | undefined {
  if (iso === undefined) return undefined
  const date = new Date(iso)
  return date.toDateString() === now.toDateString() ? time.format(date) : day.format(date)
}

/** The hour alone, for a list that already says the day. */
export const clock = (iso: string): string => time.format(new Date(iso))

const longDay = new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** Today, Tomorrow, or the day by its name. */
export function dayName(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  if (date.toDateString() === now.toDateString()) return 'Today'
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  return date.toDateString() === tomorrow.toDateString() ? 'Tomorrow' : longDay.format(date)
}
