import { createAppResponse } from 'loopzero-plugin-canvas'
import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../../bots/http.js'
import { findApp } from '../../../bots/works.js'
import { ownerOnly } from '../../../owner/access.js'

/** The app itself, apart from LoopBot: with no origin, no session of the owner and no network. */
export const GET = route()
  .policy(ownerOnly)
  .params(z.object({ id: z.string() }))
  .query(z.object({ version: z.coerce.number().int().positive().optional() }))
  .handler(async ({ params, query }) => {
    const app = await findApp(params.id, query.version)
    return app === undefined ? refuse(404, 'This app is no longer there.') : createAppResponse(app)
  })
  .build()
