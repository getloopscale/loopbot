import { setTimeout as sleep } from 'node:timers/promises'

import { readRows, toEntries } from './conversation.js'
import { readTeam } from './team.js'

/** Returns once any bot has answered the owner, at once when one did before. */
export async function firstAnswer(signal: AbortSignal, lookEveryMs = 2000): Promise<void> {
  for (;;) {
    signal.throwIfAborted()
    const { bots } = await readTeam()
    if (bots.some((bot) => toEntries(readRows(bot.sessionId)).at(-1)?.from === 'bot')) return
    await sleep(lookEveryMs, undefined, { signal })
  }
}
