import { defineDaemon } from 'loopzero/server/daemon'

import { prepareSandboxBrowserImage } from 'loopzero-agents/sandbox-backends'

import { closeEveryBrowser } from '../bots/browser.js'
import { codeJobs } from '../bots/code.js'
import { firstAnswer } from '../bots/first-answer.js'

/**
 * Turns the computers off with the app. They start again when a bot, or the owner, needs them. Their
 * image is fetched ahead, so the first one does not keep anybody waiting for a download. It is 1.5 GB
 * and keeps the disk of a small server busy, so it waits until the owner is in and has a first answer.
 */
export default defineDaemon('computers', {
  start: () => {
    const closing = new AbortController()
    firstAnswer(closing.signal)
      .then(() => prepareSandboxBrowserImage())
      .catch((error: unknown) => {
        // The first start tries again, and tells the owner.
        if (!closing.signal.aborted) console.error(error)
      })
    codeJobs.clear().catch((error: unknown) => console.error(error))
    return () => {
      closing.abort()
      return closeEveryBrowser()
    }
  },
})
