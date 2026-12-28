import { route } from 'loopzero/server/define'

import { refuse } from '../../bots/http.js'
import { ownerAccess } from '../../owner/access.js'

const answer = async ({ request }: { request: Request }) =>
  (await ownerAccess().handle(request)) ?? refuse(404, 'Not found.')

/** Whether this browser is signed in. It answers 401 to anyone else, and nothing about the team. */
export const GET = route().policy('public').handler(answer).build()

/** Signs this browser out. */
export const DELETE = route().policy('public').handler(answer).build()
