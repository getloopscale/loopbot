import type { HookHandlers } from 'loopzero-agents'
import { afterEach, expect, it, vi } from 'vitest'

import { activityNow, showsActivity } from './activity.js'

afterEach(() => vi.useRealTimers())

type Call = Parameters<NonNullable<HookHandlers['pre_tool_call']>>[0]
type Ended = Parameters<NonNullable<HookHandlers['post_tool_call']>>[0]
const call = (name: string) => ({ name, args: {} }) as Call
const ended = (name: string) => ({ name, args: {} }) as Ended

it('shows the tool a bot is running, and only on that bot', async () => {
  const hooks = showsActivity('scout', {})
  await hooks.pre_tool_call?.(call('web_search'))

  expect(activityNow('scout')).toBe('search')
  expect(activityNow('quill')).toBeUndefined()
})

it('keeps a tool that ended on show for a moment, since most end before the screen looks', async () => {
  vi.useFakeTimers()
  const hooks = showsActivity('scout', {})
  await hooks.pre_tool_call?.(call('web_fetch'))
  await hooks.post_tool_call?.(ended('web_fetch'))

  vi.advanceTimersByTime(4_000)
  expect(activityNow('scout')).toBe('read')
  vi.advanceTimersByTime(2_000)
  expect(activityNow('scout')).toBeUndefined()
})

it('goes back to the tool that still runs when another one ends', async () => {
  vi.useFakeTimers()
  const hooks = showsActivity('scout', {})
  await hooks.pre_tool_call?.(call('write_code'))
  await hooks.pre_tool_call?.(call('web_search'))
  await hooks.post_tool_call?.(ended('web_search'))

  expect(activityNow('scout')).toBe('code')
})

it('does not show a tool the guards refused, and still refuses it', async () => {
  const hooks = showsActivity('scout', {
    pre_tool_call: async () => ({ block: true, message: 'No.' }),
  })

  expect(await hooks.pre_tool_call?.(call('remember'))).toEqual({ block: true, message: 'No.' })
  expect(activityNow('scout')).toBeUndefined()
})

it('starts every turn with nothing on show', async () => {
  const cut = showsActivity('scout', {})
  await cut.pre_tool_call?.(call('write_code'))
  showsActivity('scout', {})

  expect(activityNow('scout')).toBeUndefined()
})
