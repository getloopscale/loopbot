import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { AssistantError, connectAssistant } from '../../../../bots/assistants.js'
import { handleParam, refuse, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

export const POST = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(
    z.object({
      address: z.url({ protocol: /^https?$/ }),
      /** Empty for an assistant on this machine that asks for none. */
      token: z.string().trim().max(4000),
    }),
  )
  .handler(({ params, body }) =>
    withBot(params.handle, async (bot) => {
      try {
        await connectAssistant(bot.handle, body)
        return { ok: true }
      } catch (error) {
        if (error instanceof AssistantError) return refuse(422, error.message)
        throw error
      }
    }),
  )
  .build()
