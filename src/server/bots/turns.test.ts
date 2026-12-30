import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { transcriptOf } from 'loopzero-agents/session'
import { afterAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'turns-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LOOPZERO_HOME', root)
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
const { askOnce, askTeammate, botOnScreen, isWorking, runBot, screenTurnEnded } =
  await import('./agent.js')
const { addBot, findBot } = await import('./team.js')
const { markOrigin } = await import('./origin.js')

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

it('keeps a message sent on the screen in line until the answer before it ends', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  const { sessionId } = (await findBot(handle))!
  await botOnScreen.definitionFor({ sessionId })

  let isNext = false
  const next = botOnScreen.definitionFor({ sessionId }).then(() => (isNext = true))
  await new Promise((done) => setTimeout(done, 300))
  expect(isNext).toBe(false)

  await screenTurnEnded(sessionId)
  await next
  expect(isWorking(handle)).toBe(true)
  await screenTurnEnded(sessionId)
})

it('leaves a task the owner had approved to the turn that goes on after a restart', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  const bot = (await findBot(handle))!
  const file = transcriptOf(bot.sessionId, process.cwd())
  let parentUuid: string | null = null
  const keep = (row: object) => {
    const uuid = crypto.randomUUID()
    const timestamp = new Date().toISOString()
    appendFileSync(file, `${JSON.stringify({ uuid, parentUuid, timestamp, ...row })}\n`)
    parentUuid = uuid
  }
  const says = (role: string, content: object[]) => ({ type: role, message: { role, content } })
  const origin = { kind: 'task' as const, name: 'You', turn: 'card-1', about: 'Fix the shop' }
  mkdirSync(dirname(file), { recursive: true })
  keep(says('user', [{ type: 'text', text: markOrigin(origin, 'Fix the shop.') }]))
  keep(says('assistant', [{ type: 'tool_use', id: 'call', name: 'write_code', input: {} }]))
  const toolDecisions = [{ toolUseId: 'call', behavior: 'allow' }]
  keep({ type: 'system', subtype: 'tool_decisions', toolDecisions })
  const before = started.length

  const answer = askOnce(bot, origin, 'Fix the shop.')
  await new Promise((done) => setTimeout(done, 1500))
  expect(started.slice(before)).toEqual([])

  await botOnScreen.definitionFor({ sessionId: bot.sessionId })
  keep(says('user', [{ type: 'tool_result', tool_use_id: 'call', content: 'PR 7' }]))
  keep(says('assistant', [{ type: 'text', text: 'Opened PR 7.' }]))
  await screenTurnEnded(bot.sessionId)
  expect(await answer).toBe('Opened PR 7.')
  expect(started.slice(before)).toEqual([])
})

it('lets a bot ask a teammate in any turn, and never has two wait for each other', async () => {
  const add = async (name: string) =>
    (await findBot(await addBot({ ...STARTERS[0]!.profile, name, enabled: true })))!
  const [ana, ben] = [await add('Ana'), await add('Ben')]
  const before = started.length
  // Ana is in the middle of a routine.
  const routine = runBot(ana, { kind: 'routine', name: 'Every day' }, 'Check the shop.')
  await vi.waitFor(() => expect(started).toHaveLength(before + 1))

  const answer = askTeammate(ana, 'Ben', 'Is it open?')
  await vi.waitFor(() => expect(started).toHaveLength(before + 2))
  expect(await askTeammate(ben, 'Ana', 'Why do you ask?')).toContain('waits for your answer')

  ends[before + 1]?.()
  expect(await answer).toContain('Is it open?')
  ends[before]?.()
  await routine
})
