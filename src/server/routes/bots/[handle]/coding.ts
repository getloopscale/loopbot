import { route } from 'loopzero/server/define'

import { stopCoding } from '../../../bots/code.js'
import { handleParam, refuse } from '../../../bots/http.js'
import { ownerOnly } from '../../../owner/access.js'

/** Stops LoopCode. The bot hears that its owner did it, and its turn goes on. */
export const DELETE = route()
  .policy(ownerOnly)
  .params(handleParam)
  .handler(({ params }) =>
    stopCoding(params.handle) ? { ok: true } : refuse(409, 'LoopCode is not working now.'),
  )
  .build()
