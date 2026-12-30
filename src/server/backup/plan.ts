import { lstatSync } from 'node:fs'
import { join } from 'node:path'

import type { BackupOptions } from 'loopzero-host/backup'

/** Where `start.sh` keeps everything, under the one folder the installer mounts. */
export const rootsIn = (home: string) => ({
  account: join(home, 'account'),
  bots: join(home, 'bots'),
  loopzero: join(home, 'loopzero'),
})

export const backupsIn = (home: string) => join(home, 'backups')

/** What Chromium downloads or draws again. The logins are in the rest. */
const CACHES = /^(.*[ _]?cache|Service Worker|optimization_guide_.*)$/i

/** What a backup leaves out, because it comes back by itself or would do harm. */
export const leavesOut =
  (home: string): NonNullable<BackupOptions['exclude']> =>
  (root, path) => {
    const roots: Record<string, string> = rootsIn(home)
    // A bot can make a link with a command, and it may lead anywhere.
    if (lstatSync(join(roots[root] ?? home, path), { throwIfNoEntry: false })?.isSymbolicLink()) {
      return true
    }
    if (root !== 'bots') return false
    const [folder, , inFolder, inProfile] = path.split('/')
    // An old session has old keys, and the messages after it could not be read.
    if (folder === 'channels') return inFolder === 'whatsapp'
    // Clones of repositories, which are on GitHub.
    if (folder === 'code') return true
    if (folder !== 'browsers' || inFolder === undefined) return false
    if (inFolder === 'Local State') return false
    return inFolder !== 'Default' || (inProfile !== undefined && CACHES.test(inProfile))
  }
