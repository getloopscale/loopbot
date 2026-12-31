import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, expect, it } from 'vitest'

import type { ChatEntry } from '../../shared/bots.js'

const dir = mkdtempSync(join(tmpdir(), 'loopbot-marks-'))
process.env.BOTS_DATA_DIR = dir
const { forgetMarks, markMessage, reactionsTo, withMarks } = await import('./marks.js')
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const SAID: ChatEntry[] = [
  { id: 'a', from: 'person', text: 'Hi' },
  { id: 'b', from: 'bot', text: 'The drill\nis back.' },
]

it('keeps a reaction and a pin apart, and takes each back alone', async () => {
  await markMessage('one', 'b', { reaction: '👍' })
  await markMessage('one', 'b', { pinned: true })
  expect(await withMarks('one', SAID)).toEqual([
    SAID[0],
    { ...SAID[1], reaction: '👍', pinned: true },
  ])

  await markMessage('one', 'b', { reaction: null })
  expect(await withMarks('one', SAID)).toEqual([SAID[0], { ...SAID[1], pinned: true }])
  await markMessage('one', 'b', { pinned: false })
  expect(await withMarks('one', SAID)).toEqual(SAID)
})

it('tells a bot which of its messages got a reaction, in its own conversation only', async () => {
  await markMessage('two', 'a', { reaction: '🎉' })
  await markMessage('two', 'b', { reaction: '👎' })
  expect(await reactionsTo('two', SAID)).toBe('- 👎 to: The drill is back.')
  expect(await reactionsTo('one', SAID)).toBe('')

  await forgetMarks('two')
  expect(await reactionsTo('two', SAID)).toBe('')
})
