import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'room-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LOOPZERO_HOME', root)

vi.mock('loopzero/server/agent', async (original) => ({
  ...(await original<typeof import('loopzero/server/agent')>()),
  runAgentTurn: ({ sessionId }: { sessionId: string }) =>
    Promise.resolve({ status: 'done', text: `From ${sessionId}` }),
}))
/** The conversations with a request the owner has not answered. */
const asking = new Set<string>()
vi.mock('./approvals.js', async (original) => ({
  ...(await original<typeof import('./approvals.js')>()),
  requestsOf: (sessionId: string) => Promise.resolve(asking.has(sessionId) ? [{}] : []),
}))
const { addBot, findBot } = await import('./team.js')
const { roomView, sayInRoom } = await import('./room.js')

it('does not hold the team up for a bot that needs the owner, which answers after that', async () => {
  const made = [STARTERS[0]!, STARTERS[1]!].map((one) => addBot({ ...one.profile, enabled: true }))
  const [first, second] = await Promise.all(
    (await Promise.all(made)).map(async (handle) => (await findBot(handle))!),
  )
  const said = async () => (await roomView()).entries.map((one) => one.text)
  asking.add(first!.sessionId)
  await sayInRoom(`@${first!.handle} and @${second!.handle}, hello`)
  await vi.waitFor(async () => expect(await said()).toHaveLength(2), 5000)
  expect((await said())[1]).toBe(`From ${second!.sessionId}`)

  asking.clear()
  await vi.waitFor(async () => expect(await said()).toHaveLength(3), 5000)
  expect((await said())[2]).toBe(`From ${first!.sessionId}`)
})
