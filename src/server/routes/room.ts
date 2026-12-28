import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { roomView, sayInRoom } from '../bots/room.js'
import { ownerOnly } from '../owner/access.js'

export const GET = route().policy(ownerOnly).handler(roomView).build()

/** Say something to the team. The answers arrive after this one. */
export const POST = route()
  .policy(ownerOnly)
  .body(z.object({ text: z.string().trim().min(1).max(10_000) }))
  .handler(async ({ body }) => {
    await sayInRoom(body.text)
    return { ok: true }
  })
  .build()
