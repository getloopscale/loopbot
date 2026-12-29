import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { READY_ACCOUNTS } from '../../../../../shared/ready-accounts.js'
import { AppError, connectAccountApp } from '../../../../bots/apps.js'
import { itemParams, originOf, refuse, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

const text = z.string().trim().min(1).max(500)

/** Connect one of the accounts offered by name. The answer says what the browser does next. */
export const POST = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ client: z.object({ id: text, secret: text }).optional() }))
  .handler(({ params, body, request }) =>
    withBot(params.handle, async (bot) => {
      const ready = READY_ACCOUNTS.find((one) => one.id === params.id)
      if (ready === undefined) return refuse(404, 'LoopBot does not know this account.')
      const { id, name, url } = ready
      const asked = { id, name, url, ...(body.client && { client: body.client }) }
      try {
        return await connectAccountApp(bot.handle, asked, originOf(request))
      } catch (error) {
        if (error instanceof AppError) return refuse(422, error.message)
        throw error
      }
    }),
  )
  .build()
