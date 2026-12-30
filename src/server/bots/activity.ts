import type { BotFaceActivity } from 'loopzero-ui/bot-face'
import type { HookHandlers } from 'loopzero-agents'

import { activityOf } from '../../shared/activity.js'

/** Most tools end before the screen, which looks every 3 seconds, sees them. */
const LINGER_MS = 5_000

interface Doing {
  running: string[]
  last?: { tool: string; endedAt: number }
}

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.activity')
const shared = globalThis as { [SLOT]?: Map<string, Doing> }
const bots: Map<string, Doing> = (shared[SLOT] ??= new Map())

/** What `handle` is doing in the turn it is in, for its face. Ask only about a bot that is working. */
export function activityNow(handle: string): BotFaceActivity | undefined {
  const { running = [], last } = bots.get(handle) ?? {}
  const tool = running.filter((one) => activityOf(one) !== undefined).at(-1)
  if (tool !== undefined) return activityOf(tool)
  return last === undefined || Date.now() - last.endedAt >= LINGER_MS
    ? undefined
    : activityOf(last.tool)
}

/** `guards`, which also note the tools of a new turn of `handle` as they start and end. */
export function showsActivity(handle: string, guards: HookHandlers): HookHandlers {
  const doing: Doing = { running: [] }
  bots.set(handle, doing)
  return {
    ...guards,
    pre_tool_call: async (call) => {
      const decision = await guards.pre_tool_call?.(call)
      if (decision?.block !== true) doing.running.push(call.name)
      return decision
    },
    post_tool_call: async (call) => {
      await guards.post_tool_call?.(call)
      const at = doing.running.lastIndexOf(call.name)
      if (at < 0) return
      doing.running.splice(at, 1)
      doing.last = { tool: call.name, endedAt: Date.now() }
    },
  }
}
