import { createAgentStoreHandler } from 'loopzero-agent-store'
import { route } from 'loopzero/server/define'

import { refuse } from '../../bots/http.js'
import { agents } from '../../bots/team.js'
import { ownerOnly } from '../../owner/access.js'

const handle = createAgentStoreHandler(agents)

/** The versions of a bot, and which one is in use. */
export const GET = route()
  .policy(ownerOnly)
  .handler(({ request }) => handle(request))
  .build()

/** Go back to a version. A new one is saved with the profile, whose fields are checked there. */
export const POST = route()
  .policy(ownerOnly)
  .handler(({ request }) =>
    new URL(request.url).pathname.endsWith('/activate')
      ? handle(request)
      : refuse(405, 'Save the profile of the bot instead.'),
  )
  .build()
