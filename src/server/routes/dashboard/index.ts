import { route } from 'loopzero/server/define'

import { cards } from '../../bots/works.js'
import { ownerOnly } from '../../owner/access.js'

/** The cards the bots put on the dashboard, the last renewed first. */
export const GET = route()
  .policy(ownerOnly)
  .handler(() => cards.list())
  .build()
