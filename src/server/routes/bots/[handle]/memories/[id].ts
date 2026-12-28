import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { itemParams } from '../../../../bots/http.js'
import { correct, forget } from '../../../../bots/memory.js'
import { ownerOnly } from '../../../../owner/access.js'

export const PATCH = route()
  .policy(ownerOnly)
  .params(itemParams)
  .body(z.object({ text: z.string().trim().min(1).max(300) }))
  .handler(async ({ params, body }) => {
    await correct(params.handle, params.id, body.text)
    return { ok: true }
  })
  .build()

export const DELETE = route()
  .policy(ownerOnly)
  .params(itemParams)
  .handler(async ({ params }) => {
    await forget(params.handle, params.id)
    return { ok: true }
  })
  .build()
