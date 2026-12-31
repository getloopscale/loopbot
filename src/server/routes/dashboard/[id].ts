import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { cards } from '../../bots/works.js'
import { ownerOnly } from '../../owner/access.js'

/** Take a card off the dashboard. The bot that made it can put it back. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(z.object({ id: z.string() }))
  .handler(async ({ params }) => {
    if ((await cards.get(params.id)) !== null) await cards.delete(params.id)
    return { ok: true }
  })
  .build()
