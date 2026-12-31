import { route } from 'loopzero/server/define'
import { z } from 'zod'

import { answerStep, retryRun, stopRun } from '../../../../bots/flows.js'
import { orRefuse } from '../../../../bots/http.js'
import { ownerOnly } from '../../../../owner/access.js'

/** Stop a run, go on with one that failed, or answer the step it waits at. */
export const POST = route()
  .policy(ownerOnly)
  .params(z.object({ id: z.string(), run: z.string() }))
  .body(
    z.discriminatedUnion('do', [
      z.object({ do: z.literal('stop') }),
      z.object({ do: z.literal('retry') }),
      z.object({ do: z.literal('answer'), step: z.string(), approved: z.boolean() }),
    ]),
  )
  .handler(({ params: { run }, body }) =>
    orRefuse(async () => {
      if (body.do === 'stop') await stopRun(run)
      else if (body.do === 'retry') await retryRun(run)
      else await answerStep(run, body.step, body.approved)
      return { ok: true }
    }),
  )
  .build()
