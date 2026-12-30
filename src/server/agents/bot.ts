import { botOnScreen } from '../bots/agent.js'
import { ownerOnly } from '../owner/access.js'

/** Only the owner talks to the bots here. In a chat app each bot checks its owner by itself. */
export const policy = ownerOnly

export default botOnScreen
