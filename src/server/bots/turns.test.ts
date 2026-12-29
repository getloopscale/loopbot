import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'turns-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LLM_MODEL', 'openai/gpt-4o-mini')
vi.stubEnv('OPENAI_API_KEY', 'not-a-key')

/** The model, held until the test lets each turn end. */
const started: string[] = []
const ends: (() => void)[] = []
vi.mock('loopzero/server/agent', async (original) => ({
  ...(await original<typeof import('loopzero/server/agent')>()),
  runAgentTurn: ({ message }: { message: string }) =>
    new Promise((end) => {
      started.push(message)
      ends.push(() => end({ status: 'done', text: `Re: ${message}` }))
    }),
}))
const { botOnScreen, isWorking, runBot, screenTurnEnded } = await import('./agent.js')
const { addBot, findBot } = await import('./team.js')

it('answers two messages that arrive together one after the other', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  const bot = (await findBot(handle))!
  const both = Promise.all([runBot(bot, undefined, 'one'), runBot(bot, undefined, 'two')])

  await vi.waitFor(() => expect(started).toEqual(['one']))
  expect(isWorking(bot.handle)).toBe(true)
  ends[0]?.()
  await vi.waitFor(() => expect(started).toEqual(['one', 'two']))
  ends[1]?.()

  expect(await both).toEqual([
    { status: 'done', text: 'Re: one' },
    { status: 'done', text: 'Re: two' },
  ])
  expect(isWorking(bot.handle)).toBe(false)
})

it('is at work while the owner waits for an answer on the screen', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  const bot = (await findBot(handle))!

  await botOnScreen.definitionFor({ sessionId: bot.sessionId })
  expect(isWorking(handle)).toBe(true)
  await screenTurnEnded(bot.sessionId)
  expect(isWorking(handle)).toBe(false)
})
