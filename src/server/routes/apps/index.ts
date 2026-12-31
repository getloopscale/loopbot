import { route } from 'loopzero/server/define'

import { appsView } from '../../bots/works.js'
import { ownerOnly } from '../../owner/access.js'

export const GET = route().policy(ownerOnly).handler(appsView).build()
