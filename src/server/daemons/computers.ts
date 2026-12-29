import { defineDaemon } from 'loopzero/server/daemon'

import { prepareSandboxBrowserImage } from 'loopzero-agents/sandbox-backends'

import { closeEveryBrowser } from '../bots/browser.js'
import { clearCodeJobs } from '../code/job.js'

/**
 * Turns the computers off with the app. They start again when a bot, or the owner, needs them. Their
 * image is fetched now, so the first one does not keep anybody waiting for a download.
 */
export default defineDaemon('computers', {
  start: () => {
    prepareSandboxBrowserImage().catch((error: unknown) => {
      // The first start tries again, and tells the owner.
      console.error(error)
    })
    clearCodeJobs().catch((error: unknown) => console.error(error))
    return closeEveryBrowser
  },
})
