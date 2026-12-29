import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { withBot } from '../../bots/http.js'
import { addTask, tasksView } from '../../bots/tasks.js'
import { ownerOnly } from '../../owner/access.js'

export const GET = route().policy(ownerOnly).handler(tasksView).build()

/** Give a bot a task. It works on it after this answers. */
export const POST = route()
  .policy(ownerOnly)
  .body(
    z.object({
      to: z.string(),
      title: z.string().trim().min(3).max(120),
      details: z.string().trim().max(10_000).default(''),
    }),
  )
  .handler(({ body }) =>
    withBot(body.to, async (bot) => await addTask({ ...body, to: bot.handle })),
  )
  .build()
