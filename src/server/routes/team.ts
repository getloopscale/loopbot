import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { changeTeam } from '../bots/team.js'
import { ownerOnly } from '../owner/access.js'

export const PATCH = route()
  .policy(ownerOnly)
  .body(z.object({ rules: z.string().max(10_000).optional(), autopilot: z.boolean().optional() }))
  .handler(async ({ body }) => {
    await changeTeam(body)
    return { ok: true }
  })
  .build()
