import { existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { backup, restore } from 'loopzero-host/backup'

import { backupsIn, leavesOut, rootsIn } from './plan.ts'

/**
 * Puts a backup in place of what is there. `install.sh` runs it with plain Node while the app is off.
 * What was there is kept as a backup of its own, so a restore can be undone the same way.
 */
const [home, name] = process.argv.slice(2)
if (home === undefined || name === undefined || !/^[\w.-]+$/.test(name)) {
  throw new Error('usage: restore.ts <home> <name of the backup>')
}
const undo = `before-restore-${new Date().toISOString().replace(/[:.]/g, '-')}`
await backup({ roots: rootsIn(home), out: join(backupsIn(home), undo), exclude: leavesOut(home) })

// WhatsApp stays connected: its newest keys are the ones here, and no backup has them.
const channels = join(rootsIn(home).bots, 'channels')
const handles = existsSync(channels) ? readdirSync(channels) : []
const sessions = handles
  .map((handle) => ({
    at: join(channels, handle, 'whatsapp'),
    aside: join(home, `${undo}-${handle}`),
  }))
  .filter(({ at }) => existsSync(at))
for (const { at, aside } of sessions) renameSync(at, aside)
try {
  await restore({ from: join(backupsIn(home), name), roots: rootsIn(home) })
} finally {
  for (const { at, aside } of sessions) {
    mkdirSync(dirname(at), { recursive: true })
    renameSync(aside, at)
  }
}
console.log(`Restored ${name}. To undo it, restore ${undo}.`)
