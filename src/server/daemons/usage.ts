import { defineDaemon } from 'loopzero/server/daemon'

import { screenTurnEnded } from '../bots/agent.js'
import { keepUsage } from '../bots/usage.js'

/**
 * Keeps what the bots use from the moment the app is up. The module of the agent loads only with the
 * first message on the screen, too late for the profile and for the turns of a chat app or a task.
 */
export default defineDaemon('usage', { start: () => keepUsage(screenTurnEnded) })
