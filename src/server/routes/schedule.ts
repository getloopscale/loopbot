import { route } from 'loopzero/server/define'

import { agenda } from '../bots/routines.js'
import { ownerOnly } from '../owner/access.js'

export const GET = route().policy(ownerOnly).handler(agenda).build()
