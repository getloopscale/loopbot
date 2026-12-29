import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { keepGitHubApp } from '../bots/accounts.js'
import { refuse } from '../bots/http.js'
import { ownerOnly } from '../owner/access.js'

/** Keep the app GitHub made for this LoopBot, and say where the owner chooses its repositories. */
export const POST = route()
  .policy(ownerOnly)
  .body(z.object({ code: z.string().min(1).max(500), state: z.string().max(200) }))
  .handler(async ({ body }) => {
    const url = await keepGitHubApp(body.code, body.state)
    return url === undefined ? refuse(400, 'This GitHub page was used or is too old.') : { url }
  })
  .build()
