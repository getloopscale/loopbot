import { describe, expect, it } from 'vitest'

import { cronInWords, inWords, toCron } from './schedule'

describe('a schedule picked on screen', () => {
  it.each([
    [{ kind: 'hourly' }, '0 * * * *', 'Every hour'],
    [{ kind: 'daily', time: '08:05' }, '5 8 * * *', 'Every day at 08:05'],
    [{ kind: 'weekdays', time: '18:30' }, '30 18 * * 1-5', 'Every weekday at 18:30'],
    [{ kind: 'weekly', weekday: 0, time: '00:00' }, '0 0 * * 0', 'Every Sunday at 00:00'],
  ] as const)('%o runs as "%s" and reads "%s"', (schedule, cron, words) => {
    expect(toCron(schedule)).toBe(cron)
    expect(inWords(schedule)).toBe(words)
  })
})

describe('a schedule a bot made', () => {
  it.each([
    ['* * * * *', 'Every minute'],
    ['*/5 * * * *', 'Every 5 minutes'],
    ['@every 30s', 'Every 30 seconds'],
    ['@every 1h', 'Every hour'],
    ['@at 2026-12-31T12:00:00Z', 'Once, Dec 31, 2026, 9:00 AM'],
    ['0 * * * *', 'Every hour'],
    ['15 * * * *', 'Every hour, 15 minutes past'],
    ['0 9 * * *', 'Every day at 09:00'],
    ['30 8 * * 1-5', 'Every weekday at 08:30'],
    ['0 9 * * 7', 'Every Sunday at 09:00'],
    // Nothing shorter says these right, so they stay as they are.
    ['0 9 1 * *', '0 9 1 * *'],
    ['0 9-17 * * *', '0 9-17 * * *'],
    ['0 9 * * 1,3', '0 9 * * 1,3'],
  ])('%s reads "%s"', (cron, words) => {
    expect(cronInWords(cron, 'America/Sao_Paulo').replaceAll('\u202f', ' ')).toBe(words)
  })
})
