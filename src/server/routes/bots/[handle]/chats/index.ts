import { route } from 'loopzero/server/define'

import { handleParam, withBot } from '../../../../bots/http.js'
import { addChat } from '../../../../bots/team.js'
import { ownerOnly } from '../../../../owner/access.js'

/** Start another conversation with a bot, which can answer in all of them at once. */
export const POST = route()
  .policy(ownerOnly)
  .params(handleParam)
  .handler(({ params }) =>
    withBot(params.handle, async (bot) => ({ id: await addChat(bot.handle) })),
  )
  .build()
