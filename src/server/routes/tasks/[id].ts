import { CardNotFoundError, MoveRejectedError } from 'loopzero-board'
import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { refuse } from '../../bots/http.js'
import { moveTask } from '../../bots/tasks.js'
import { ownerOnly } from '../../owner/access.js'

/** Stop a task, or do it again. The same `requestId` twice, as in a double click, does it once. */
export const PATCH = route()
  .policy(ownerOnly)
  .params(z.object({ id: z.string() }))
  .body(z.object({ to: z.enum(['doing', 'canceled']), requestId: z.string().min(1).max(100) }))
  .handler(async ({ params, body }) => {
    try {
      await moveTask(params.id, body.to, body.requestId)
      return { ok: true }
    } catch (error) {
      if (error instanceof CardNotFoundError) return refuse(404, 'This task is gone.')
      if (error instanceof MoveRejectedError) return refuse(409, 'This task has moved on already.')
      throw error
    }
  })
  .build()
