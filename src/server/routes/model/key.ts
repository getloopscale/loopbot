import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../bots/http.js'
import { modelView, saveKey } from '../../model/connection.js'
import { ownerOnly } from '../../owner/access.js'

/** The key never comes back: the answer says only which models it opened. */
export const POST = route()
  .policy(ownerOnly)
  .body(z.object({ key: z.string().trim().min(1).max(500) }))
  .handler(async ({ body }) => {
    const refusal = await saveKey(body.key)
    return refusal === undefined ? await modelView() : refuse(422, refusal)
  })
  .build()
