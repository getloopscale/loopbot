import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { createSqliteTraceStore, getTraceStore, setTraceStore } from 'loopzero/server/agent'

import type { TeamUsageView, UsageView } from '../../shared/bots.js'
import { DATA_DIR } from './store.js'
import { readTeam, sessionsOf } from './team.js'

const DAY_MS = 24 * 60 * 60_000
const DAYS = 30
/** More turns than a team takes in a month. */
const MOST_TURNS = 10_000

/**
 * Keep how long each turn took and what it used, and tell `onEnd` whose turn it was. The words stay
 * in the conversation only.
 */
export function keepUsage(onEnd: (sessionId: string) => void): void {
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
      if (span.name === 'agent.run' && typeof sessionId === 'string') onEnd(sessionId)
      await store.recordSpan(span)
    },
  })
}

/** What a bot used in the last days, whoever started its turns. `sessions` are its conversations. Without them, what all the bots did. */
export async function usageOf(sessions?: readonly string[]): Promise<UsageView> {
  const from = Date.now() - DAYS * DAY_MS
  const lists = await Promise.all(
    (sessions ?? [undefined]).map((sessionId) =>
      getTraceStore()?.list({
        agentName: 'bot',
        ...(sessionId === undefined ? {} : { sessionId }),
        from,
        limit: MOST_TURNS,
      }),
    ),
  )
  const runs = lists.flatMap((one) => one ?? [])
  const priced = runs.filter((one) => one.costUsd !== undefined)
  return {
    days: DAYS,
    turns: runs.length,
    tokens: runs.reduce((sum, one) => sum + (one.totalTokens ?? 0), 0),
    costUsd: priced.reduce((sum, one) => sum + (one.costUsd ?? 0), 0),
    unpriced: runs.length - priced.length,
  }
}

/** What the team used, with the bot that used the most first. A bot that left counts in the total. */
export async function teamUsage(): Promise<TeamUsageView> {
  const [{ bots }, total] = await Promise.all([readTeam(), usageOf()])
  const each = await Promise.all(
    bots.map(async (bot) => ({ handle: bot.handle, ...(await usageOf(sessionsOf(bot))) })),
  )
  return { ...total, bots: each.sort((a, b) => b.costUsd - a.costUsd || b.tokens - a.tokens) }
}
