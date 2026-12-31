import { route } from 'loopzero/server/define'

import { teamUsage } from '../bots/usage.js'
import { ownerOnly } from '../owner/access.js'

export const GET = route().policy(ownerOnly).handler(teamUsage).build()
