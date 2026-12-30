import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { transcriptOf } from 'loopzero-agents/session'
import { afterAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'first-answer-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_HOME', root)

const { firstAnswer } = await import('./first-answer.js')
const { addBot, findBot } = await import('./team.js')

it('waits for the first answer of a bot, and no longer', async () => {
  let isAnswered = false
  const answered = firstAnswer(AbortSignal.timeout(20_000), 20).then(() => (isAnswered = true))
  const { sessionId } = (await findBot(await addBot({ ...STARTERS[0]!.profile, enabled: true })))!
  await new Promise((done) => setTimeout(done, 200))
  expect(isAnswered).toBe(false)

  const said = (type: string, text: string) =>
    JSON.stringify({
      type,
      uuid: type,
      parentUuid: type === 'user' ? null : 'user',
      timestamp: new Date().toISOString(),
      message: { role: type, content: [{ type: 'text', text }] },
    })
  const file = transcriptOf(sessionId, process.cwd())
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${said('user', 'Hello')}\n`)
  await new Promise((done) => setTimeout(done, 200))
  expect(isAnswered).toBe(false)

  writeFileSync(file, `${said('user', 'Hello')}\n${said('assistant', 'Hi there')}\n`)
  await answered
})

it('stops waiting when the app closes', async () => {
  const closing = new AbortController()
  vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(root, 'empty-')))
  vi.resetModules()
  const waiting = (await import('./first-answer.js')).firstAnswer(closing.signal, 20)
  closing.abort()
  await expect(waiting).rejects.toThrow()
})
