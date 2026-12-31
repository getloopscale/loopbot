import { route } from 'loopzero/server/define'

import { isAnswering } from '../../../../bots/agent.js'
import { dropRequests } from '../../../../bots/approvals.js'
import { deleteConversation } from '../../../../bots/conversation.js'
import { itemParams, refuse, withBot } from '../../../../bots/http.js'
import { forgetMarks } from '../../../../bots/marks.js'
import { removeChat } from '../../../../bots/team.js'
import { ownerOnly } from '../../../../owner/access.js'

/** Delete a conversation. The main one goes only with its bot. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(({ params: { handle, id } }) =>
    withBot(handle, async (bot) => {
      if (bot.chats?.some((one) => one.sessionId === id) !== true) {
        return refuse(404, 'This conversation is no longer there.')
      }
      if (isAnswering(id)) {
        return refuse(409, 'An answer is on its way here. Stop it, or wait for it to end.')
      }
      await removeChat(handle, id)
      await dropRequests(id)
      await forgetMarks(id)
      await deleteConversation(id)
      return { ok: true }
    }),
  )
  .build()
