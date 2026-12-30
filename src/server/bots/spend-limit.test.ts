import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { getTraceStore } from 'loopzero/server/agent'
import { expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'spend-limit-'))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_HOME', root)
vi.stubEnv('LOOPZERO_AUTH_HOME', root)
vi.stubEnv('LLM_MODEL', 'openai/gpt-4o-mini')
vi.stubEnv('OPENAI_API_KEY', 'sk-not-a-key-of-anyone')
// Nothing listens here: a turn that is let through ends with an error of the connection.
vi.stubEnv('OPENAI_API_BASE_URL', 'http://127.0.0.1:9/v1')

const DAY_MS = 24 * 60 * 60_000

it('starts no turn once the whole team spent the limit, and counts only the last 30 days', async () => {
  const { runBot } = await import('./agent.js')
  const { addBot, changeTeam, findBot } = await import('./team.js')
  const { keepUsage } = await import('./usage.js')
  keepUsage(() => Promise.resolve())
  const spend = (index: number, costUsd: number, endedAt: number) =>
    getTraceStore()!.recordSpan({
      traceId: String(index).padStart(32, '0'),
      spanId: String(index).padStart(16, '0'),
      name: 'agent.run',
      startedAt: endedAt - 1000,
      endedAt,
      status: 'ok',
      attributes: { agent: 'bot', sessionId: `s-${index}`, 'cost.usd': costUsd },
    })
  const bot = (await findBot(await addBot({ ...STARTERS[0]!.profile, enabled: true })))!
  const reached = { status: 'error', error: expect.stringContaining('your limit of $2') as string }

  await changeTeam({ spendLimitUsd: 2 })
  await spend(1, 50, Date.now() - 31 * DAY_MS)
  await spend(2, 1.5, Date.now())
  expect(await runBot(bot, undefined, 'Hello')).not.toMatchObject(reached)

  // Another bot of the team spends the rest.
  await spend(3, 0.5, Date.now())
  expect(await runBot(bot, undefined, 'Hello')).toMatchObject(reached)

  await changeTeam({ spendLimitUsd: 0 })
  expect(await runBot(bot, undefined, 'Hello')).not.toMatchObject(reached)
}, 60_000)
