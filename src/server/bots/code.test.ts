import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

import { afterAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'code-'))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('PATH', [root, process.env.PATH].join(delimiter))
// Stands where Docker does, with an agent inside that starts a command and never ends.
writeFileSync(
  join(root, 'docker'),
  `#!${process.execPath}
if (process.argv[2] !== 'run') process.exit(0)
const say = (message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\\n')
require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
  const { id, method } = JSON.parse(line)
  if (method === 'initialize') say({ id, result: { protocolVersion: 1, agentCapabilities: {} } })
  if (method === 'session/new') say({ id, result: { sessionId: 's' } })
  if (method === 'session/prompt') say({ method: 'session/update', params: { sessionId: 's', update: { sessionUpdate: 'tool_call', toolCallId: '1', title: 'Bash: npm test' } } })
})
`,
)
chmodSync(join(root, 'docker'), 0o755)
vi.stubGlobal('fetch', () => Promise.resolve(Response.json([])))
vi.mock('./apps.js', () => ({ gitHubAccessOf: () => Promise.resolve(() => 'token') }))
vi.mock('../model/connection.js', () => ({
  modelConnection: {
    confinedAccess: () => ({ provider: 'openai', key: 'placeholder', rules: [] }),
  },
}))
const { codingOf, stopCoding, writeCodeTool } = await import('./code.js')
const { addBot, findBot } = await import('./team.js')

afterAll(() => rmSync(root, { recursive: true, force: true }))

it('shows what LoopCode does for a bot, and stops it when the owner says so', async () => {
  const handle = await addBot({ ...STARTERS[0]!.profile, enabled: true })
  const bot = await findBot(handle)
  if (bot === undefined) throw new Error('no bot')
  const writeCode = await writeCodeTool(bot, 'openai/gpt-5.2')
  expect(codingOf(handle)).toBeUndefined()

  const said = writeCode?.handler({ repository: 'pine/shop', task: 'Fix the opening hours.' })
  await vi.waitFor(() =>
    expect(codingOf(handle)).toEqual({ repository: 'pine/shop', step: 'Bash: npm test' }),
  )

  expect(stopCoding(handle)).toBe(true)
  expect(await said).toMatch(/^Your owner stopped LoopCode/)
  expect(codingOf(handle)).toBeUndefined()
  expect(stopCoding(handle)).toBe(false)
})
