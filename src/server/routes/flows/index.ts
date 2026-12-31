import { route } from 'loopzero/server/define'

import { addFlow, flowsView, flowTextSchema } from '../../bots/flows.js'
import { ownerOnly } from '../../owner/access.js'

export const GET = route().policy(ownerOnly).handler(flowsView).build()

export const POST = route()
  .policy(ownerOnly)
  .body(flowTextSchema)
  .handler(async ({ body }) => ({ id: await addFlow(body) }))
  .build()
