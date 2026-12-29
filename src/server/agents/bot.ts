import { botOnScreen, screenTurnEnded } from '../bots/agent.js'
import { keepUsage } from '../bots/usage.js'
import { ownerOnly } from '../owner/access.js'

keepUsage(screenTurnEnded)

/** Only the owner talks to the bots here. In a chat app each bot checks its owner by itself. */
export const policy = ownerOnly

export default botOnScreen
