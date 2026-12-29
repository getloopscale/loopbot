import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { listBrowserTabs } from 'loopzero-host/browser'
import { afterAll, expect, it } from 'vitest'

import { launchComputer } from './computer.js'

/** Needs Docker. The first run builds the browser image, which takes minutes. */
const root = mkdtempSync(join(tmpdir(), 'loopbot-computer-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const running = () =>
  execFileSync('docker', ['ps', '--filter', 'name=loopbot-computer-', '--format', '{{.Names}}'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)

it.skipIf(process.env.LOOPBOT_LIVE !== '1')(
  'gives each bot a computer of its own and leaves none behind',
  async () => {
    const before = running()
    const computers = await Promise.all(
      ['scout', 'quill'].map((handle) =>
        launchComputer(join(root, handle), { onRequest: (held) => void held.drop() }),
      ),
    )
    try {
      expect(running().filter((name) => !before.includes(name))).toHaveLength(2)
      for (const computer of computers) {
        expect(await listBrowserTabs(computer)).not.toHaveLength(0)
      }
    } finally {
      await Promise.all(computers.map((computer) => computer.close()))
    }
    expect(running().filter((name) => !before.includes(name))).toHaveLength(0)
  },
  90_000,
)
