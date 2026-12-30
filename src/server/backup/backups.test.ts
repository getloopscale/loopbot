import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { expect, it } from 'vitest'

import { keepBackup } from './backups.js'

/** The folder of an installed app, with what a bot and its browser leave in it. */
function installed(): { home: string; put: (path: string, text: string) => void } {
  const home = mkdtempSync(join(tmpdir(), 'backups-'))
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(home, path)), { recursive: true })
    writeFileSync(join(home, path), text)
  }
  put('account/auth.json', 'the sign-in')
  put('loopzero/projects/app/one.jsonl', 'a conversation')
  put('bots/team.json', 'the team')
  put('bots/files/scout/sales.csv', 'May,412')
  put('bots/browsers/scout/Default/Cookies', 'a login')
  put('bots/browsers/scout/Default/Code Cache/js', 'a cache')
  put('bots/browsers/scout/component_crx_cache/part', 'a download')
  put('bots/channels/scout/whatsapp/session/creds.json', 'keys')
  put('bots/channels/scout/telegram/pairing.json', 'who may write')
  // As a command of the bot can make.
  symlinkSync('/etc/passwd', join(home, 'bots/files/scout/link'))
  return { home, put }
}

it('keeps what cannot come back by itself, once a day, for a week', async () => {
  const { home, put } = installed()
  for (let day = 1; day <= 9; day += 1) await keepBackup(home, new Date(Date.UTC(2026, 0, day)))
  expect(readdirSync(join(home, 'backups'))).toEqual(
    [3, 4, 5, 6, 7, 8, 9].map((day) => `2026-01-0${day}`),
  )

  put('bots/team.json', 'changed later that day')
  await keepBackup(home, new Date(Date.UTC(2026, 0, 9, 20)))
  const kept = join(home, 'backups/2026-01-09')
  expect(readFileSync(join(kept, 'bots/team.json'), 'utf8')).toBe('the team')
  expect(existsSync(join(kept, 'bots/browsers/scout/Default/Cookies'))).toBe(true)
  expect(existsSync(join(kept, 'bots/channels/scout/telegram/pairing.json'))).toBe(true)
  for (const left of [
    'files/scout/link',
    'channels/scout/whatsapp',
    'browsers/scout/component_crx_cache',
    'browsers/scout/Default/Code Cache',
  ]) {
    expect(existsSync(join(kept, 'bots', left)), left).toBe(false)
  }
})

it('drops what a restore set aside after a week, and leaves the folders of others', async () => {
  const { home, put } = installed()
  const names = [
    'before-restore-2026-01-02T23-59-59-999Z',
    'before-restore-2026-01-03T00-00-00-000Z',
    'before-restore-mine',
    'my own copy',
  ]
  for (const name of names) put(`backups/${name}/bots/team.json`, 'the team')
  await keepBackup(home, new Date(Date.UTC(2026, 0, 9)))
  expect(readdirSync(join(home, 'backups'))).toEqual(['2026-01-09', ...names.slice(1)])
})

it('goes back to a backup, and back again, as the installer does it', async () => {
  const { home, put } = installed()
  await keepBackup(home, new Date(Date.UTC(2026, 0, 1)))
  put('bots/team.json', 'broken')
  put('account/auth.json', 'gone')
  put('bots/channels/scout/whatsapp/session/creds.json', 'newer keys')

  const restore = (name: string) =>
    execFileSync(process.execPath, [join(import.meta.dirname, 'restore.ts'), home, name], {
      encoding: 'utf8',
    })
  const read = (path: string) => readFileSync(join(home, path), 'utf8')
  const said = restore('2026-01-01')
  expect([read('bots/team.json'), read('account/auth.json')]).toEqual(['the team', 'the sign-in'])

  expect(read('bots/channels/scout/whatsapp/session/creds.json')).toBe('newer keys')

  restore(/restore (before-restore-\S+)\./.exec(said)?.[1] ?? '')
  expect([read('bots/team.json'), read('account/auth.json')]).toEqual(['broken', 'gone'])
}, 30_000)
