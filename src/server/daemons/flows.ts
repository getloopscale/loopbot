import { defineDaemon } from 'loopzero/server/daemon'

import { resumeFlows } from '../bots/flows.js'

/** Goes on with the flows that were running when the app closed. */
export default defineDaemon('flows', { start: () => resumeFlows() })
