import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { flowTextSchema, flowView, removeFlow, saveFlow } from '../../../bots/flows.js'
import { flowGone, orRefuse } from '../../../bots/http.js'
import { ownerOnly } from '../../../owner/access.js'

const idParam = z.object({ id: z.string() })

export const GET = route()
  .policy(ownerOnly)
  .params(idParam)
  .handler(async ({ params }) => (await flowView(params.id)) ?? flowGone())
  .build()

export const PUT = route()
  .policy(ownerOnly)
  .params(idParam)
  .body(flowTextSchema.extend({ enabled: z.boolean() }))
  .handler(({ params, body }) =>
    orRefuse(async () => ((await saveFlow(params.id, body)) ? { ok: true } : flowGone())),
  )
  .build()

/** Delete a flow with its runs. One that goes on stops. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(idParam)
  .handler(async ({ params }) => {
    await removeFlow(params.id)
    return { ok: true }
  })
  .build()
