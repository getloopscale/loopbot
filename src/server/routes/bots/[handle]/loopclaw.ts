import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { handleParam, refuse, withBot } from '../../../bots/http.js'
import { connectLoopClaw, disconnectLoopClaw, LoopClawError } from '../../../bots/loopclaw.js'
import { ownerOnly } from '../../../owner/access.js'

export const PUT = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(
    z.object({
      address: z.url({ protocol: /^https?$/ }),
      token: z.string().trim().min(1).max(4000),
    }),
  )
  .handler(({ params, body }) =>
    withBot(params.handle, async (bot) => {
      try {
        await connectLoopClaw(bot.handle, body)
        return { ok: true }
      } catch (error) {
        if (error instanceof LoopClawError) return refuse(422, error.message)
        throw error
      }
    }),
  )
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(handleParam)
  .handler(async ({ params }) => {
    await disconnectLoopClaw(params.handle)
    return { ok: true }
  })
  .build()
