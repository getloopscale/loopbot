import { defineDaemon } from 'loopzero/server/daemon'

import { startChannels } from '../bots/channels.js'

/** Keeps the bots listening in Telegram, WhatsApp, Slack and Discord while the app runs. */
export default defineDaemon('channels', { start: () => startChannels() })
