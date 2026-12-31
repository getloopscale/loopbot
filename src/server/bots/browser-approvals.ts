import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import {
  type BrowserApprovalRules,
  type BrowserApprovals,
  createBrowserApprovals,
} from 'loopzero-host/browser-approvals'
import { createTeamRuntime, defineTeam } from 'loopzero-team'
import { createSqliteTeamStore } from 'loopzero-team/sqlite'
import { z } from 'zod'

import type { BrowserRules, PendingRequest } from '../../shared/bots.js'
import { DATA_DIR, jsonFile } from './store.js'
import { askOwner } from './channels.js'

/** What a page in the browser of a bot sends waits for the owner. The waiting is LoopZero's. */

const rulesSchema = z.object({ allow: z.array(z.string()), live: z.array(z.string()) })
const NO_RULES: BrowserApprovalRules = { allow: [], live: [] }

const file = jsonFile<Record<string, BrowserApprovalRules>>(
  'browser-rules.json',
  z.record(z.string(), rulesSchema),
  () => ({}),
)

mkdirSync(DATA_DIR, { recursive: true })
/** Asks the owner whatever the autopilot says, and keeps who answered what, and when. */
const gates = createTeamRuntime({
  team: defineTeam({
    bots: [],
    gates: {
      send: {
        question: 'Send this?',
        outcome: z.object({ send: z.boolean() }),
        autopilot: { by: 'owner' },
      },
    },
  }),
  store: createSqliteTeamStore({ path: join(DATA_DIR, 'browser-approvals.db') }),
  ask: () => Promise.reject(new Error('Only the owner decides what a browser sends.')),
  autopilot: () => Promise.resolve(false),
  notifyOwner: ({ scope }) => askOwner(scope),
})

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.browser-approvals')
const shared = globalThis as {
  [SLOT]?: {
    approvals: Map<string, BrowserApprovals>
    driven: Set<string>
    /** The conversation whose turn uses the browser of each bot, or was the last to. */
    holders: Map<string, string>
  }
}
const open = () =>
  (shared[SLOT] ??= { approvals: new Map(), driven: new Set(), holders: new Map() })

/** How often a turn that waits for the browser looks again. */
const LOOK_MS = 1000

/** The conversation the browser of a bot is in. */
export const browserHolder = (handle: string): string | undefined => open().holders.get(handle)

/**
 * A bot has one browser and may answer in several conversations. The first turn that uses it keeps
 * it until that turn ends. Call this once in a turn, before its first use: it also begins the turn
 * for the approvals, which forgets what the owner refused in the one before. `false`: another
 * conversation still has it.
 */
export async function takeBrowser(
  { handle, sessionId }: { handle: string; sessionId: string },
  { isBusy, waitMs }: { isBusy: (sessionId: string) => boolean; waitMs: number },
): Promise<boolean> {
  const { holders } = open()
  const givesUpAt = Date.now() + waitMs
  for (;;) {
    const holder = holders.get(handle)
    // Nothing is awaited between this look and the taking, so two turns never both get it.
    if (holder === undefined || holder === sessionId || !isBusy(holder)) {
      holders.set(handle, sessionId)
      approvalsOf(handle).newTurn()
      return true
    }
    if (Date.now() >= givesUpAt) return false
    await sleep(LOOK_MS)
  }
}

export function approvalsOf(handle: string): BrowserApprovals {
  const { approvals, driven } = open()
  const known = approvals.get(handle)
  if (known !== undefined) return known
  const made = createBrowserApprovals({
    rules: {
      read: async () => (await file.read())[handle] ?? NO_RULES,
      write: async (rules) => void (await file.update((all) => ({ ...all, [handle]: rules }))),
    },
    personDrives: () => driven.has(handle),
    record: async ({ id, what, url, pageUrl }) => {
      const decision = await gates.decide('send', {
        scope: handle,
        subject: { kind: 'browser-request', id, what, url, page: pageUrl },
      })
      if (decision.status !== 'waiting') throw new Error('Only the owner answers this gate.')
      const { requestId } = decision
      return {
        settle: async (send) =>
          (await gates.answer(requestId, { outcome: { send }, by: 'owner' })) === 'settled',
      }
    },
  })
  approvals.set(handle, made)
  return made
}

/** Whether the owner has the browser now. What they do themselves is never held. */
export function ownerDrives(handle: string, drives: boolean): void {
  const { driven } = open()
  if (drives) driven.add(handle)
  else driven.delete(handle)
}

export const isBrowserWaiting = (handle: string): boolean =>
  approvalsOf(handle).requests().length > 0

/** Whether what the browser of a bot waits for came from this conversation. */
export const isBrowserIn = ({ handle, sessionId }: { handle: string; sessionId: string }) =>
  (browserHolder(handle) ?? sessionId) === sessionId

/** Text of a page, shown as text: as Markdown it could draw a request that looks like another. */
function asText(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${fence}text\n${text}\n${fence}`
}

export function browserRequestsOf(handle: string): PendingRequest[] {
  return approvalsOf(handle)
    .requests()
    .map(({ id, what, method, url, pageUrl, content }) => ({
      id,
      question: `Send this to ${new URL(url).host}?`,
      subject: what,
      preview: asText(`${method} ${url}\nFrom the page ${pageUrl}\n\n${content}`.trim()),
      browser: true,
    }))
}

export async function forgetBrowserRules(handle: string): Promise<void> {
  await file.update(({ [handle]: _gone, ...rest }) => rest)
  open().approvals.delete(handle)
  open().holders.delete(handle)
}

export async function browserRulesOf(handle: string): Promise<BrowserRules> {
  const { allow, live } = (await file.read())[handle] ?? NO_RULES
  return {
    allowed: [...allow, ...live.map((host) => `LIVE ${host}`)],
    stopped: approvalsOf(handle).stopped(),
  }
}
