import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import {
  type BrowserGateOptions,
  type BrowserRequest,
  type HeldBrowserRequest,
  mayChangeSomething,
} from 'loopzero-host/browser'
import { createTeamRuntime, defineTeam } from 'loopzero-team'
import { createSqliteTeamStore } from 'loopzero-team/sqlite'
import { z } from 'zod'

import type { BrowserRules, PendingRequest } from '../../shared/bots.js'
import { DATA_DIR, jsonFile } from './store.js'
import { findBot } from './team.js'
import { tellOwner } from './channels.js'

/**
 * What a page in the browser of a bot sends waits here for the owner. The gate below the page holds
 * it, so it makes no difference whether the bot clicked a button or a page tricked it into one.
 */

const rulesSchema = z.object({
  /** Requests the owner never wants to be asked about, as `POST example.com/search`. */
  allow: z.array(z.string()),
  /** Hosts that may keep a live connection, which cannot be held message by message. */
  live: z.array(z.string()),
})
type Rules = z.infer<typeof rulesSchema>

const file = jsonFile<Record<string, Rules>>(
  'browser-rules.json',
  z.record(z.string(), rulesSchema),
  () => ({}),
)

interface Waiting {
  readonly request: HeldBrowserRequest
  readonly key: string
  /** The id of its record, once the record is written. */
  readonly recorded: Promise<string>
  /** Tells the bot how it ended. */
  readonly tell: (outcome: string) => void
}

/** What there is to know about the browser of one bot while the app runs. */
interface Desk {
  rules: Rules
  setLiveHosts: ((hosts: readonly string[]) => Promise<void>) | undefined
  /** Until when what a page sends counts as the doing of the bot. */
  actingUntil: number
  waiting: Map<string, Waiting>
  /** What the bot has not been told yet. The owner can answer before the click is over. */
  untold: Promise<string>[]
  /** What the owner said no to in this turn, so a second try does not ask again. */
  refused: Set<string>
  /** What pages tried by themselves, and how often. */
  stopped: Map<string, number>
}

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.browser-approvals')
const shared = globalThis as { [SLOT]?: Map<string, Desk> }
const desks = () => (shared[SLOT] ??= new Map())

function deskOf(handle: string): Desk {
  const known = desks().get(handle)
  if (known !== undefined) return known
  const desk: Desk = {
    rules: { allow: [], live: [] },
    setLiveHosts: undefined,
    actingUntil: 0,
    waiting: new Map(),
    untold: [],
    refused: new Set(),
    stopped: new Map(),
  }
  desks().set(handle, desk)
  return desk
}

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
  notifyOwner: async ({ scope, subject }) => {
    const name = (await findBot(scope))?.profile.name ?? 'A bot'
    const problem = await tellOwner(
      scope,
      `${name} needs your yes to send this from its browser:\n${String(subject.what)}\n\nOpen the app to see it and answer.`,
    )
    if (problem !== undefined) console.error(`No chat app took the request: ${problem}`)
  },
})

const whatOf = ({ method, url }: BrowserRequest): string => {
  const { host, pathname } = new URL(url)
  return `${method} ${host}${pathname}`
}

/** How long after a tool of the browser ended what a page sends is still the doing of the bot. */
const AFTERMATH_MS = 10_000
const MOST_STOPPED = 30

function noteStopped(desk: Desk, what: string): void {
  const before = desk.stopped.get(what) ?? 0
  desk.stopped.delete(what)
  desk.stopped.set(what, before + 1)
  const [oldest] = desk.stopped.keys()
  if (desk.stopped.size > MOST_STOPPED && oldest !== undefined) desk.stopped.delete(oldest)
}

function ask(handle: string, desk: Desk, request: HeldBrowserRequest): void {
  const what = whatOf(request)
  // What `navigator.sendBeacon` sends: a page measures itself with it and cannot read an answer.
  if (request.resourceType === 'Ping') {
    noteStopped(desk, what)
    void request.drop()
    return
  }
  const key = `${request.method} ${request.url} ${request.body ?? ''}`
  const twin = [...desk.waiting.values()].some((one) => one.key === key)
  const acting = Date.now() < desk.actingUntil
  if (!acting || twin || desk.refused.has(key)) {
    if (!acting) noteStopped(desk, what)
    else if (!twin) {
      desk.untold.push(
        Promise.resolve(`${what}: the owner already said no to this, and nothing was sent.`),
      )
    }
    void request.drop()
    return
  }
  const id = randomUUID()
  let tell = (_outcome: string) => {}
  desk.untold.push(new Promise<string>((done) => (tell = done)))
  const recorded = gates
    .decide('send', {
      scope: handle,
      // The body stays out of the record: it can carry what the owner typed.
      subject: { kind: 'browser-request', id, what, url: request.url, page: request.pageUrl },
    })
    .then((decision) => {
      if (decision.status !== 'waiting') throw new Error('Only the owner answers this gate.')
      return decision.requestId
    })
  recorded.catch((error: unknown) => {
    console.error(error)
    desk.waiting.delete(id)
    void request.drop()
    tell(`${what}: it was not sent, because the app could not ask the owner.`)
  })
  desk.waiting.set(id, { request, key, recorded, tell })
}

/** The options of the gate on the browser of a bot. `ownerDrives`: whether the owner has it now. */
export async function gateFor(
  handle: string,
  ownerDrives: () => boolean,
): Promise<BrowserGateOptions & { liveHosts: readonly string[] }> {
  const desk = deskOf(handle)
  desk.rules = (await file.read())[handle] ?? { allow: [], live: [] }
  return {
    holds: (request) =>
      mayChangeSomething(request) && !ownerDrives() && !desk.rules.allow.includes(whatOf(request)),
    onRequest: (request) => ask(handle, desk, request),
    liveHosts: desk.rules.live,
    onLiveBlocked: ({ host }) => noteStopped(desk, `LIVE ${host}`),
  }
}

/** The gate is up. When it ends, nothing waits any more. */
export function gateIsUp(
  handle: string,
  gate: { setLiveHosts: (hosts: readonly string[]) => Promise<void>; exited: Promise<void> },
): void {
  const desk = deskOf(handle)
  desk.setLiveHosts = gate.setLiveHosts
  void gate.exited.then(() => {
    desk.setLiveHosts = undefined
    for (const [id, { request, tell }] of desk.waiting) {
      desk.waiting.delete(id)
      tell(`${whatOf(request)}: it was not sent, because the browser closed.`)
    }
  })
}

const WEB_ADDRESS = /^(?:https?:\/\/|about:blank$)/i

/** Before a tool of the browser runs. Returns why it may not. */
export function beforeBrowserTool(
  handle: string,
  args: Record<string, unknown>,
): string | undefined {
  const { url } = args
  // The other kinds of address reach the files and the settings of the browser itself.
  if (typeof url === 'string' && /^[a-z][a-z0-9+.-]*:/i.test(url) && !WEB_ADDRESS.test(url)) {
    return 'The browser opens only http and https addresses.'
  }
  const desk = deskOf(handle)
  desk.actingUntil = Infinity
  return undefined
}

/** The owner, or someone else, asked for something new. */
export function newBrowserTurn(handle: string): void {
  deskOf(handle).refused.clear()
}

/** After a tool of the browser ran: waits for the owner, and returns what they decided. */
export async function afterBrowserTool(handle: string): Promise<string[]> {
  const desk = deskOf(handle)
  const outcomes: string[] = []
  try {
    while (desk.untold.length > 0) {
      outcomes.push(...(await Promise.all(desk.untold.splice(0))))
      // A page often sends one thing after the other.
      await sleep(1000)
    }
  } finally {
    desk.actingUntil = Date.now() + AFTERMATH_MS
  }
  return outcomes
}

export const isBrowserWaiting = (handle: string): boolean => deskOf(handle).waiting.size > 0

/** The body as a person reads it, whatever the page packed it in. */
function readable({ body, hasBody, headers }: BrowserRequest): string {
  if (body === undefined) {
    return hasBody ? 'It carries something the browser does not show, such as a file.' : ''
  }
  const type = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type')?.[1]
  if (type?.includes('x-www-form-urlencoded') === true) {
    return [...new URLSearchParams(body)].map(([name, value]) => `${name}: ${value}`).join('\n')
  }
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

/** Text of a page, shown as text: as Markdown it could draw a request that looks like another. */
function asText(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${fence}text\n${text}\n${fence}`
}

export function browserRequestsOf(handle: string): PendingRequest[] {
  return [...deskOf(handle).waiting].map(([id, { request }]) => {
    const what = whatOf(request)
    const lines = [`${request.method} ${request.url}`, `From the page ${request.pageUrl}`]
    return {
      id,
      question: `Send this to ${new URL(request.url).host}?`,
      subject: what,
      preview: asText([...lines, '', readable(request)].join('\n').trim()),
      browser: true,
    }
  })
}

/** The owner's answer. `false`: it no longer waits. */
export async function answerBrowser(
  handle: string,
  id: string,
  { send, always }: { send: boolean; always: boolean },
): Promise<boolean> {
  const desk = deskOf(handle)
  const one = desk.waiting.get(id)
  if (one === undefined) return false
  const settled = await gates.answer(await one.recorded, { outcome: { send }, by: 'owner' })
  if (settled !== 'settled') return false
  const what = whatOf(one.request)
  if (send && always) await allowInBrowser(handle, what)
  try {
    if (send) {
      const { sent, status } = await one.request.send()
      const answer = status === undefined ? 'The site did not answer.' : `It answered ${status}.`
      one.tell(
        sent
          ? `${what}: the owner approved it and it was sent once. ${answer}`
          : `${what}: the owner approved it, but the page had already given it up, so nothing was sent.`,
      )
    } else {
      desk.refused.add(one.key)
      await one.request.drop()
      one.tell(
        `${what}: the owner said no, and nothing was sent. Do not look for another way to send it now, and go on with the rest of the work. When the owner asks for it again in a new message, do it again: they decide each time.`,
      )
    }
  } catch (error) {
    one.tell(`${what}: the browser failed while it was being answered. Look before trying again.`)
    throw error
  } finally {
    desk.waiting.delete(id)
  }
  return true
}

const LIVE = 'LIVE '

async function changeRules(handle: string, change: (rules: Rules) => Rules): Promise<void> {
  const all = await file.update((now) => ({
    ...now,
    [handle]: change(now[handle] ?? { allow: [], live: [] }),
  }))
  const desk = deskOf(handle)
  desk.rules = all[handle] ?? { allow: [], live: [] }
  await desk.setLiveHosts?.(desk.rules.live)
}

const listOf = (what: string) => (what.startsWith(LIVE) ? 'live' : 'allow')
const nameOf = (what: string) => (what.startsWith(LIVE) ? what.slice(LIVE.length) : what)

/** From now on this goes out without asking. */
export async function allowInBrowser(handle: string, what: string): Promise<void> {
  deskOf(handle).stopped.delete(what)
  await changeRules(handle, (rules) => {
    const list = listOf(what)
    return { ...rules, [list]: [...new Set([...rules[list], nameOf(what)])] }
  })
}

export async function askAgainInBrowser(handle: string, what: string): Promise<void> {
  await changeRules(handle, (rules) => {
    const list = listOf(what)
    return { ...rules, [list]: rules[list].filter((one) => one !== nameOf(what)) }
  })
}

export async function forgetBrowserRules(handle: string): Promise<void> {
  await file.update(({ [handle]: _gone, ...rest }) => rest)
  desks().delete(handle)
}

export async function browserRulesOf(handle: string): Promise<BrowserRules> {
  const { allow, live } = (await file.read())[handle] ?? { allow: [], live: [] }
  return {
    allowed: [...allow, ...live.map((host) => LIVE + host)],
    stopped: [...deskOf(handle).stopped].map(([what, times]) => ({ what, times })).reverse(),
  }
}
