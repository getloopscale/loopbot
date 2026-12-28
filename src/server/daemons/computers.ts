import { defineDaemon } from 'loopzero/server/daemon'

import { closeEveryBrowser } from '../bots/browser.js'

/** Turns the computers off with the app. They start again when a bot, or the owner, needs them. */
export default defineDaemon('computers', { start: () => closeEveryBrowser })
