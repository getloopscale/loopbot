import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../bots/http.js'
import { modelConnection } from '../../model/connection.js'
import { ownerOnly } from '../../owner/access.js'

export const GET = route()
  .policy(ownerOnly)
  .handler(() => modelConnection.view())
  .build()

/** Another model for every bot that names none. It has to answer once before it is kept. */
export const PUT = route()
  .policy(ownerOnly)
  .body(z.object({ model: z.string().trim().min(1).max(200) }))
  .handler(async ({ body }) => {
    const refusal = await modelConnection.choose(body.model)
    return refusal === undefined ? await modelConnection.view() : refuse(422, refusal.message)
  })
  .build()
