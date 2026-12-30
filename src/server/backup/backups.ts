import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { backup } from 'loopzero-host/backup'

import type { BackupView } from '../../shared/bots.js'
import { backupsIn, leavesOut, rootsIn } from './plan.ts'

/** How many days are kept. */
const KEPT = 7
const LOOK_MS = 60 * 60_000
const DAY = /^\d{4}-\d{2}-\d{2}$/
/** What `restore.ts` sets aside before it writes, with the day it did. */
const SET_ASIDE = /^before-restore-(\d{4}-\d{2}-\d{2})T/

/** On `globalThis` for the reason the scheduler is: see `../bots/routines.ts`. */
const SLOT = Symbol.for('app.backups')
const shared = globalThis as { [SLOT]?: BackupView }

/** The last backup, and what went wrong with it. `undefined` where the app keeps none. */
export const lastBackup = (): BackupView | undefined => shared[SLOT]

async function daysIn(home: string): Promise<string[]> {
  await mkdir(backupsIn(home), { recursive: true, mode: 0o700 })
  return (await readdir(backupsIn(home))).filter((name) => DAY.test(name)).sort()
}

/** Make the backup of the day, once, and drop the oldest ones after it is whole. */
export async function keepBackup(home: string, now = new Date()): Promise<void> {
  const today = now.toISOString().slice(0, 10)
  if (!(await daysIn(home)).includes(today)) {
    // A crash can leave a part of one. Under a name of its own, it is never taken for a backup.
    const part = join(backupsIn(home), `${today}.part`)
    await rm(part, { recursive: true, force: true })
    await backup({ roots: rootsIn(home), out: part, exclude: leavesOut(home) })
    await rename(part, join(backupsIn(home), today))
  }
  const days = await daysIn(home)
  const oldest = new Date(now.getTime() - (KEPT - 1) * 24 * LOOK_MS).toISOString().slice(0, 10)
  const setAside = (await readdir(backupsIn(home))).filter((name) => {
    const day = SET_ASIDE.exec(name)?.[1]
    return day !== undefined && day < oldest
  })
  for (const old of [...days.slice(0, -KEPT), ...setAside]) {
    await rm(join(backupsIn(home), old), { recursive: true, force: true })
  }
}

/** Look every hour, so a server that is off at night still gets the backup of the day. */
export function startBackups(home: string): () => void {
  async function look(): Promise<void> {
    try {
      await keepBackup(home)
      shared[SLOT] = { day: (await daysIn(home)).at(-1) }
    } catch (error) {
      console.error('The backup of today was not made.', error)
      const reason = error instanceof Error ? error.message : String(error)
      shared[SLOT] = { day: (await daysIn(home).catch(() => [])).at(-1), problem: reason }
    }
  }
  void look()
  const timer = setInterval(() => void look(), LOOK_MS)
  return () => clearInterval(timer)
}
