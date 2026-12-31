import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, beforeEach, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'chats-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LOOPZERO_HOME', root)
vi.stubEnv('LLM_MODEL', 'openai/gpt-4o-mini')
vi.stubEnv('OPENAI_API_KEY', 'not-a-key')

const { botOnScreen, isWorking, screenTurnEnded } = await import('./agent.js')
const { approvalsOf, takeBrowser, browserHolder } = await import('./browser-approvals.js')
const { addBot, addChat, chatOf, findBot, findBotBySession, removeChat } = await import('./team.js')
const { teamView } = await import('./views.js')

let handle: string
let main: string
let side: string
beforeEach(async () => {
  handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  main = (await findBot(handle))!.sessionId
  side = await addChat(handle)
})

it('answers in two conversations of one bot at once, and one after the other in each', async () => {
  await botOnScreen.definitionFor({ sessionId: main })
  await botOnScreen.definitionFor({ sessionId: side })

  let isNext = false
  const next = botOnScreen.definitionFor({ sessionId: side }).then(() => (isNext = true))
  await screenTurnEnded(main)
  await new Promise((done) => setTimeout(done, 300))
  expect(isNext).toBe(false)
  expect(isWorking(handle)).toBe(true)

  await screenTurnEnded(side)
  await next
  await screenTurnEnded(side)
  expect(isWorking(handle)).toBe(false)
})

it('knows the bot of each conversation, and forgets a closed one', async () => {
  expect(await findBotBySession(side)).toMatchObject({ handle, sessionId: side })
  const bot = (await findBot(handle))!
  expect(chatOf(bot, undefined)?.sessionId).toBe(main)
  expect(chatOf(bot, side)?.sessionId).toBe(side)
  expect(chatOf(bot, 'of-another-bot')).toBeUndefined()

  await removeChat(handle, side)
  expect(await findBotBySession(side)).toBeUndefined()
  expect(await findBotBySession(main)).toBeDefined()
})

it('shows a bot at work in the list whichever conversation it works in', async () => {
  await botOnScreen.definitionFor({ sessionId: side })
  const row = (await teamView()).bots.find((one) => one.handle === handle)
  expect(row?.state).toBe('working')
  await screenTurnEnded(side)
})

it('keeps the browser with the turn that uses it, and what the owner refused in it', async () => {
  const busy = new Set([main, side])
  const isBusy = (sessionId: string) => busy.has(sessionId)
  const newTurn = vi.spyOn(approvalsOf(handle), 'newTurn')

  expect(await takeBrowser({ handle, sessionId: main }, { isBusy, waitMs: 0 })).toBe(true)
  expect(await takeBrowser({ handle, sessionId: side }, { isBusy, waitMs: 0 })).toBe(false)
  expect(browserHolder(handle)).toBe(main)
  // A new turn forgets what was refused, so the one that did not get the browser may not begin.
  expect(newTurn).toHaveBeenCalledTimes(1)

  busy.delete(main)
  expect(await takeBrowser({ handle, sessionId: side }, { isBusy, waitMs: 0 })).toBe(true)
  expect(browserHolder(handle)).toBe(side)
  expect(newTurn).toHaveBeenCalledTimes(2)
})
