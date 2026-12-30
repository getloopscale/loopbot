import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { createSqliteTraceStore, getTraceStore, setTraceStore } from 'loopzero/server/agent'

import type { UsageView } from '../../shared/bots.js'
import { DATA_DIR } from './store.js'

const DAY_MS = 24 * 60 * 60_000
const DAYS = 30
/** More turns than a team takes in a month. */
const MOST_TURNS = 10_000

/**
 * Keep how long each turn took and what it used, and tell `onEnd` whose turn it was. The words stay
 * in the conversation only.
 */
export function keepUsage(onEnd: (sessionId: string) => Promise<void>): void {
  mkdirSync(DATA_DIR, { recursive: true })
  const store = createSqliteTraceStore({
    path: join(DATA_DIR, 'usage.db'),
    retention: { maxAgeMs: DAYS * DAY_MS },
  })
  setTraceStore({
    ...store,
    recordRun: () => Promise.resolve(),
    recordSpan: async (span) => {
      const { sessionId } = span.attributes
      if (span.name === 'agent.run' && typeof sessionId === 'string') await onEnd(sessionId)
      await store.recordSpan(span)
    },
  })
}

/** What a bot used in the last days, whoever started its turns. With no bot, what all of them did. */
export async function usageOf(sessionId?: string): Promise<UsageView> {
  const runs =
    (await getTraceStore()?.list({
      agentName: 'bot',
      ...(sessionId === undefined ? {} : { sessionId }),
      from: Date.now() - DAYS * DAY_MS,
      limit: MOST_TURNS,
    })) ?? []
  const priced = runs.filter((one) => one.costUsd !== undefined)
  return {
    days: DAYS,
    turns: runs.length,
    tokens: runs.reduce((sum, one) => sum + (one.totalTokens ?? 0), 0),
    costUsd: priced.reduce((sum, one) => sum + (one.costUsd ?? 0), 0),
    unpriced: runs.length - priced.length,
  }
}
