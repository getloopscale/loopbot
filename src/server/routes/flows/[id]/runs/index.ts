import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { startFlow } from '../../../../bots/flows.js'
import { flowGone, orRefuse } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** Run it now. The run goes on after this answer. */
export const POST = route()
  .policy(ownerOnly)
  .params(z.object({ id: z.string() }))
  .handler(({ params }) =>
    orRefuse(async () => {
      const id = await startFlow(params.id)
      return id === undefined ? flowGone() : { id }
    }),
  )
  .build()
