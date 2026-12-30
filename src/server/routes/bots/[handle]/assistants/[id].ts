import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { disconnectAssistant, setAssistantAsks } from '../../../../bots/assistants.js'
import { itemParams } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

export const PATCH = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ asks: z.boolean() }))
  .handler(async ({ params, body }) => {
    await setAssistantAsks(params.handle, params.id, body.asks)
    return { ok: true }
  })
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(async ({ params }) => {
    await disconnectAssistant(params.handle, params.id)
    return { ok: true }
  })
  .build()
