import { route } from 'loopzero/server/define'

import { filesOf } from '../bots/files.js'
import { readTeam } from '../bots/team.js'
import { ownerOnly } from '../owner/access.js'

/** Every file the owner gave the team and the team made, the newest first. */
export const GET = route()
  .policy(ownerOnly)
  .handler(async () => {
    const { bots } = await readTeam()
    const each = await Promise.all(bots.map(({ handle }) => filesOf(handle)))
    return each.flat().sort((a, b) => b.changedAt.localeCompare(a.changedAt))
  })
  .build()
