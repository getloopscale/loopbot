import { route } from 'loopzero/server/define'

import { refuse } from '../../bots/http.js'
import { ownerAccess } from '../../owner/access.js'

/** Trades the ticket of a sign-in link for a session. */
export const POST = route()
  // The visitor has no session yet: the ticket is what lets them in.
  .policy('public')
  .handler(
    async ({ request }) => (await ownerAccess().handle(request)) ?? refuse(404, 'Not found.'),
  )
  .build()
