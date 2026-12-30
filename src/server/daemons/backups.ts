import { defineDaemon } from 'loopzero/server/daemon'

import { startBackups } from '../backup/backups.js'

/** Keeps a week of backups for an installed app. In development there is nothing to keep. */
export default defineDaemon('backups', {
  start: () => {
    const home = process.env.LOOPBOT_KEEPS_BACKUPS_OF
    return home === undefined ? undefined : startBackups(home)
  },
})
