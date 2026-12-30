import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { buildAgentCard, createA2AJsonRpcHandler } from 'loopzero-agents/a2a'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import type { Bot } from './team.js'

const root = mkdtempSync(join(tmpdir(), 'assistants-'))
vi.stubEnv('BOTS_DATA_DIR', root)
const {
  assistantAccessOf,
  assistantsOf,
  assistantToolOf,
  connectAssistant,
  disconnectAssistant,
  setAssistantAsks,
} = await import('./assistants.js')

const TOKEN = 'a'.repeat(32)
const asked: string[] = []
/** An assistant as LoopClaw serves one: a public card, and a door that wants the token. */
const door = createA2AJsonRpcHandler({
  authorize: (header) => header === `Bearer ${TOKEN}`,
  respond: async (text) => {
    asked.push(text)
    return '3 files'
  },
  maxBodyBytes: 65_536,
  timeoutMs: 5_000,
})
let address: string
const server = createServer((request, response) => {
  let body = ''
  request.on('data', (part: Buffer) => (body += part.toString()))
  request.on('end', async () => {
    if (request.url === '/.well-known/agent-card.json') {
      const card = buildAgentCard({
        name: 'My  Claw',
        description: 'Works on files',
        route: '/a2a',
        baseUrl: address,
      })
      return response
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify(card))
    }
    if (request.url !== '/a2a') return response.writeHead(404).end('not found')
    const answer = await door(
      new Request(`${address}/a2a`, {
        method: 'POST',
        headers: { authorization: request.headers.authorization ?? '' },
        body,
      }),
    )
    response.writeHead(answer.status, { 'content-type': 'application/json' })
    response.end(await answer.text())
  })
})
beforeAll(async () => {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.close()
  rmSync(root, { recursive: true, force: true })
})

const bot = (handle: string) => ({ handle, profile: { name: 'Scout' } }) as Bot

it('gives work to an assistant that took the token, and checks it without costing a turn', async () => {
  await connectAssistant('scout', { address, token: TOKEN })
  expect(asked).toEqual([])
  expect(await assistantsOf('scout')).toEqual([
    { id: 'my-claw', name: 'My Claw', url: address, asks: true },
  ])
  expect(await assistantAccessOf(bot('ledger'))).toEqual([])

  const [access] = await assistantAccessOf(bot('scout'))
  expect(assistantToolOf(access?.tool.name ?? '')).toBe('my-claw')
  expect(await access?.tool.handler({ message: 'How many files are there?' })).toBe('3 files')
  expect(asked).toEqual(['How many files are there?'])
})

it('asks the owner before each piece of work, until the owner says it need not', async () => {
  await connectAssistant('scout', { address, token: TOKEN })
  const [before] = await assistantAccessOf(bot('scout'))
  expect(before?.approval).toMatchObject({
    question: 'Let Scout give this work to My Claw?',
    onTimeout: 'abort',
  })

  await setAssistantAsks('scout', 'my-claw', false)
  const [after] = await assistantAccessOf(bot('scout'))
  expect(after?.approval).toBeUndefined()
})

it('keeps one entry for an address connected twice, and none after it is disconnected', async () => {
  await connectAssistant('scout', { address, token: TOKEN })
  await connectAssistant('scout', { address, token: TOKEN })
  expect(await assistantsOf('scout')).toHaveLength(1)
  await disconnectAssistant('scout', 'my-claw')
  expect(await assistantAccessOf(bot('scout'))).toEqual([])
})

it('says why an assistant was not connected, and keeps nothing', async () => {
  await expect(connectAssistant('scout', { address, token: 'wrong' })).rejects.toThrow(
    'This assistant does not accept the token.',
  )
  const nobody = 'http://127.0.0.1:9'
  await expect(connectAssistant('scout', { address: nobody, token: TOKEN })).rejects.toThrow()
  expect(await assistantsOf('scout')).toEqual([])
})
