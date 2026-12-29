import { route } from 'loopzero/server/define'

import { handleParam, withBot } from '../../../../bots/http.js'
import { addSkill, skillSchema } from '../../../../bots/skills.js'
import { ownerOnly } from '../../../../owner/access.js'

export const POST = route()
  .policy(ownerOnly)
  .params(handleParam)
  .body(skillSchema)
  .handler(({ params, body }) =>
    withBot(params.handle, async () => {
      await addSkill(body)
      return { ok: true }
    }),
  )
  .build()
