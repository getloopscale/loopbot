import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createA2AJsonRpcHandler } from 'loopzero-agents/a2a'
import { afterAll, beforeAll, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'loopclaw-'))
vi.stubEnv('BOTS_DATA_DIR', root)
const { connectLoopClaw, disconnectLoopClaw, loopClawOf, loopClawTool } =
  await import('./loopclaw.js')

const TOKEN = 'a'.repeat(32)
const asked: string[] = []
/** What LoopClaw serves its door with. */
const door = createA2AJsonRpcHandler({
  authorize: (header) => header === `Bearer ${TOKEN}`,
  respond: async (text) => {
    asked.push(text)
    return '3 files'
  },
  maxBodyBytes: 65_536,
  timeoutMs: 5_000,
})
const server = createServer((request, response) => {
  let body = ''
  request.on('data', (part: Buffer) => (body += part.toString()))
  request.on('end', async () => {
    if (request.url !== '/a2a') return response.writeHead(404).end('not found')
    const answer = await door(
      new Request('http://127.0.0.1/a2a', {
        method: 'POST',
        headers: { authorization: request.headers.authorization ?? '' },
        body,
      }),
    )
    response.writeHead(answer.status, { 'content-type': 'application/json' })
    response.end(await answer.text())
  })
})
let address: string
beforeAll(async () => {
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.close()
  rmSync(root, { recursive: true, force: true })
})

it('gives work to a LoopClaw that took the token, and checks it without costing a turn', async () => {
  await connectLoopClaw('claw', { address, token: TOKEN })
  expect(asked).toEqual([])
  expect(await loopClawOf('claw')).toBe(address)
  expect(await loopClawTool('scout')).toBeUndefined()

  const tool = await loopClawTool('claw')
  expect(await tool?.handler({ message: 'How many files are there?' })).toBe('3 files')
  expect(asked).toEqual(['How many files are there?'])

  await disconnectLoopClaw('claw')
  expect(await loopClawTool('claw')).toBeUndefined()
})

it('says why a LoopClaw was not connected, and keeps nothing', async () => {
  await expect(connectLoopClaw('claw', { address, token: 'wrong' })).rejects.toThrow(
    'LoopClaw does not accept this token.',
  )
  const nobody = 'http://127.0.0.1:9'
  await expect(connectLoopClaw('claw', { address: nobody, token: TOKEN })).rejects.toThrow(
    'Nothing answers at http://127.0.0.1:9/a2a.',
  )
  expect(await loopClawOf('claw')).toBeUndefined()
})
