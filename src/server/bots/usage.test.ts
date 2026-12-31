import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createSqliteTraceStore, setTraceStore } from 'loopzero/server/agent'
import type { DaemonContext } from 'loopzero/server/daemon'
import { afterAll, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'usage-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
vi.stubEnv('LOOPZERO_HOME', root)

const { default: usage } = await import('../daemons/usage.js')
const { usageOf } = await import('./usage.js')

it('shows what a bot used before a restart, before any bot has worked again', async () => {
  const now = Date.now()
  const before = createSqliteTraceStore({ path: join(root, 'usage.db') })
  await before.recordSpan({
    traceId: 'a'.repeat(32),
    spanId: 'b'.repeat(16),
    name: 'agent.run',
    startedAt: now - 1000,
    endedAt: now,
    status: 'ok',
    attributes: { agent: 'bot', sessionId: 's-1', 'cost.usd': 0.0032, 'tokens.total': 120 },
  })
  setTraceStore(undefined)

  await usage.start({} as DaemonContext)

  expect(await usageOf(['s-1'])).toMatchObject({ turns: 1, tokens: 120, costUsd: 0.0032 })
})
