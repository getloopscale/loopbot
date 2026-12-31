import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { REACTIONS } from '../../../../shared/bots.js'
import { chatQuery, handleParam, withChat } from '../../../bots/http.js'
import { markMessage } from '../../../bots/marks.js'
import { ownerOnly } from '../../../owner/access.js'

/** The owner reacts to a message, pins it, or takes either back. */
export const PATCH = route()
  .policy(ownerOnly)
  .params(handleParam)
  .query(chatQuery)
  .body(
    z.object({
      id: z.string().min(1).max(200),
      reaction: z.enum(REACTIONS).nullable().optional(),
      pinned: z.boolean().optional(),
    }),
  )
  .handler(({ params, query, body: { id, ...change } }) =>
    withChat(params.handle, query.chat, async (bot) => {
      await markMessage(bot.sessionId, id, change)
      return { ok: true }
    }),
  )
  .build()
