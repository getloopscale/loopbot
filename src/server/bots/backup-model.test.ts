import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { json } from 'node:stream/consumers'

import { afterAll, beforeAll, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'backup-model-'))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LOOPZERO_HOME', root)
vi.stubEnv('LOOPZERO_SEARCH', 'off')
vi.stubEnv('LLM_MODEL', 'openai/gpt-4o-mini')
vi.stubEnv('OPENAI_API_KEY', 'sk-not-a-key-of-anyone')

/** An account whose first model reached its limit. */
const account = createServer((request, response) => {
  void json(request).then((body) => {
    const { model } = body as { model: string }
    if (model === 'gpt-4o-mini') {
      const error = { message: 'You reached your limit.', type: 'insufficient_quota' }
      response.writeHead(429, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ error: { ...error, code: 'insufficient_quota' } }))
      return
    }
    const delta = { role: 'assistant', content: `From ${model}` }
    const choices = [{ index: 0, delta, finish_reason: 'stop' }]
    const chunk = { id: '1', object: 'chat.completion.chunk', created: 1, model, choices }
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`)
  })
})
beforeAll(async () => {
  await new Promise<void>((done) => account.listen(0, '127.0.0.1', done))
  const { port } = account.address() as AddressInfo
  vi.stubEnv('OPENAI_API_BASE_URL', `http://127.0.0.1:${port}/v1`)
})
afterAll(() => {
  account.close()
  rmSync(root, { recursive: true, force: true })
})

it('answers with the backup model when the first one reached its limit', async () => {
  const { runBot } = await import('./agent.js')
  const { addBot, changeTeam, findBot } = await import('./team.js')
  const bot = (await findBot(await addBot({ ...STARTERS[0]!.profile, enabled: true })))!
  expect(await runBot(bot, undefined, 'Hello')).toMatchObject({ status: 'error' })

  await changeTeam({ backupModel: 'openai/gpt-4.1-mini' })
  expect(await runBot(bot, undefined, 'Hello')).toMatchObject({
    status: 'done',
    text: 'From gpt-4.1-mini',
  })
}, 60_000)
