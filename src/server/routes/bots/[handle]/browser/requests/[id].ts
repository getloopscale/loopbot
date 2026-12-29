import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { answerBrowser } from '../../../../../bots/browser-approvals.js'
import { itemParams, refuse, withBot } from '../../../../../bots/http.js'
import { ownerOnly } from '../../../../../owner/access.js'

/** The owner lets a page send what it wants to send, once or always, or says no. */
export const POST = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ send: z.boolean(), always: z.boolean().default(false) }))
  .handler(({ params, body }) =>
    withBot(params.handle, async (bot) =>
      (await answerBrowser(bot.handle, params.id, body))
        ? { ok: true }
        : refuse(409, 'This request no longer waits: the page or the browser was closed.'),
    ),
  )
  .build()
