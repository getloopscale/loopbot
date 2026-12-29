import { route } from 'loopzero/server/define'
import { z } from 'zod'

import {
  channelIdSchema,
  channelKeysSchema,
  linkChannel,
  unlinkChannel,
} from '../../../../bots/channels.js'
import { refuse, withBot } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

const params = z.object({ handle: z.string(), id: channelIdSchema })

export const PUT = route()
  .policy(ownerOnly)
  .params(params)
  .body(z.object({ keys: channelKeysSchema }))
  .handler(({ params: { handle, id }, body }) =>
    withBot(handle, async (bot) =>
      (await linkChannel(bot.handle, id, body.keys))
        ? { ok: true }
        : refuse(422, 'The service did not accept this. Copy it again and try once more.'),
    ),
  )
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(params)
  .handler(({ params: { handle, id } }) =>
    withBot(handle, async (bot) => {
      await unlinkChannel(bot.handle, id)
      return { ok: true }
    }),
  )
  .build()
