import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'removal-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
const { forgetBrowser } = await import('./browser.js')

it('leaves no login of a removed bot for the next one with its name', async () => {
  const profile = join(root, 'browsers', 'scout')
  mkdirSync(profile, { recursive: true })
  writeFileSync(join(profile, 'Cookies'), 'signed in')
  mkdirSync(join(root, 'browsers', 'scout-2'))

  await forgetBrowser('scout')
  expect(existsSync(profile)).toBe(false)
  expect(existsSync(join(root, 'browsers', 'scout-2'))).toBe(true)
})
