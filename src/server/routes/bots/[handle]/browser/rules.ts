import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { allowInBrowser, askAgainInBrowser } from '../../../../bots/browser-approvals.js'
import { handleParam, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** What the browser of the bot sends without asking. */
export const PUT = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(z.object({ what: z.string().min(1).max(2000), allow: z.boolean() }))
  .handler(({ params, body }) =>
    withBot(params.handle, async (bot) => {
      await (body.allow ? allowInBrowser : askAgainInBrowser)(bot.handle, body.what)
      return { ok: true }
    }),
  )
  .build()
