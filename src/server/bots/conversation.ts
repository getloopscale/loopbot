import {
  deleteSession,
  readThreadHistoryFile,
  threadToUIMessages,
  transcriptOf,
} from 'loopzero-agents/session'

import type { ChatEntry, WorkItem } from '../../shared/bots.js'
import { FILE_TOOLS, GIVEN } from '../../shared/files.js'
import { BUILT, SHOWN } from '../../shared/works.js'
import { appToolOf } from './apps.js'
import { assistantToolOf } from './assistants.js'
import { REMEMBERED } from './memory.js'
import { readOrigin, SILENT } from './origin.js'

export type Row = Record<string, unknown>
type Part = { type: string; [key: string]: unknown }

const isRow = (value: unknown): value is Row => typeof value === 'object' && value !== null

/** When each message was written, by the id the messages are listed under. */
function timesOf(rows: readonly Row[]): Map<string, string> {
  const times = new Map<string, string>()
  for (const row of rows) {
    if (typeof row.timestamp !== 'string') continue
    const id = isRow(row.message) && typeof row.message.id === 'string' ? row.message.id : row.uuid
    if (typeof id === 'string' && !times.has(id)) times.set(id, row.timestamp)
  }
  return times
}

/** The text of a tool result, whichever of its two shapes it was stored in. */
function resultText(output: unknown): string {
  if (typeof output === 'string') return output
  if (!Array.isArray(output)) return ''
  return output
    .map((block: unknown) => (isRow(block) && typeof block.text === 'string' ? block.text : ''))
    .join('')
}

type Did =
  | 'searched'
  | 'read'
  | 'opened'
  | 'calculated'
  | 'ran'
  | 'scheduled'
  | 'gave'
  | 'remembered'
  | 'asked'
  | 'assistant'
  | 'handed'
  | 'published'
  | 'built'
  | 'showed'
  | 'used'

/** How many of each thing, in the owner's words. */
const PHRASES: Record<Did, (count: number) => string> = {
  read: (count) => (count === 1 ? 'read a page' : `read ${count} pages`),
  searched: (count) => (count === 1 ? 'searched the web' : `searched the web ${count} times`),
  opened: (count) => (count === 1 ? 'opened a file' : `opened ${count} files`),
  calculated: (count) =>
    count === 1 ? 'worked something out' : `worked something out ${count} times`,
  scheduled: (count) => (count === 1 ? 'made a routine' : `made ${count} routines`),
  ran: (count) => (count === 1 ? 'ran a command' : `ran ${count} commands`),
  gave: (count) => (count === 1 ? 'made a file' : `made ${count} files`),
  remembered: (count) => (count === 1 ? 'remembered a fact' : `remembered ${count} facts`),
  asked: (count) => (count === 1 ? 'asked a teammate' : `asked teammates ${count} times`),
  assistant: (count) => (count === 1 ? 'asked an assistant' : `asked assistants ${count} times`),
  handed: (count) => (count === 1 ? 'handed over a task' : `handed over ${count} tasks`),
  published: (count) => (count === 1 ? 'published a post' : `published ${count} posts`),
  built: (count) => (count === 1 ? 'made an app' : `worked on apps ${count} times`),
  showed: (count) =>
    count === 1 ? 'put a card on the dashboard' : `put ${count} cards on the dashboard`,
  used: (count) => (count === 1 ? 'used an app' : `used apps ${count} times`),
}

/** What a finished tool call did. A tool without a line here is not shown to the owner. */
function workOf(part: Part): { did: Did; item: WorkItem } | undefined {
  if (part.type !== 'dynamic-tool' || part.state !== 'output-available') return undefined
  const input = isRow(part.input) ? part.input : {}
  const said = (key: string) => (typeof input[key] === 'string' ? input[key] : '')
  const id = String(part.toolCallId)
  switch (part.toolName) {
    case 'web_fetch':
      return { did: 'read', item: { id, label: said('url'), href: said('url') } }
    case 'web_search':
      return { did: 'searched', item: { id, label: said('query') } }
    case 'calculate':
      return { did: 'calculated', item: { id, label: 'Ran code to get the exact answer' } }
    case 'schedule_job':
      if (!resultText(part.output).startsWith('{"ok":true')) return undefined
      return { did: 'scheduled', item: { id, label: said('prompt') } }
    case 'run_command':
      return { did: 'ran', item: { id, label: said('command').slice(0, 300) } }
    case 'give_file': {
      const [given = ''] = resultText(part.output).split('\n')
      if (!given.startsWith(GIVEN)) return undefined
      return {
        did: 'gave',
        item: { id, label: said('path'), href: given.slice(GIVEN.length).trim() },
      }
    }
    case 'remember':
      if (resultText(part.output) !== REMEMBERED) return undefined
      return { did: 'remembered', item: { id, label: said('fact') } }
    case 'ask_teammate':
      return { did: 'asked', item: { id, label: said('question'), detail: said('name') } }
    case 'hand_over_task':
      return { did: 'handed', item: { id, label: said('title'), detail: said('name') } }
    case 'publish_post': {
      const post = /posts\/([a-z0-9-]+)/.exec(resultText(part.output))?.[1]
      if (post === undefined) return undefined
      return { did: 'published', item: { id, label: said('title'), href: `/api/posts/${post}` } }
    }
    case 'build_app':
    case 'show_on_dashboard': {
      const { id: made, title } = isRow(input.artifact) ? input.artifact : input
      if (typeof made !== 'string' || typeof title !== 'string') return undefined
      const answer = resultText(part.output)
      if (!answer.startsWith(BUILT) && !answer.startsWith(SHOWN)) return undefined
      return answer.startsWith(BUILT)
        ? { did: 'built', item: { id, label: title, href: `/?at=studio&open=${made}` } }
        : { did: 'showed', item: { id, label: title, href: '/?at=dashboard' } }
    }
    default: {
      if (FILE_TOOLS.includes(String(part.toolName))) {
        return { did: 'opened', item: { id, label: said('path') } }
      }
      const assistant = assistantToolOf(String(part.toolName))
      if (assistant !== undefined) {
        return { did: 'assistant', item: { id, label: said('message'), detail: assistant } }
      }
      const used = appToolOf(String(part.toolName))
      if (used === undefined) return undefined
      return { did: 'used', item: { id, label: used.tool, detail: used.app } }
    }
  }
}

/** How a routine that waited for one thing ends its last answer, which is for the scheduler. */
const ENDS = /\[DONE\]\s*$/

/** What leaves no trace, so a routine with nothing to say need not show it. */
const LOOKED: readonly Did[] = ['searched', 'read', 'opened', 'calculated']

/** `Read 3 pages, published a post`. */
function summaryOf(work: readonly { did: Did }[]): string {
  const counts = new Map<Did, number>()
  for (const { did } of work) counts.set(did, (counts.get(did) ?? 0) + 1)
  const text = [...counts].map(([did, count]) => PHRASES[did](count)).join(', ')
  return text.replace(/^./, (letter) => letter.toUpperCase())
}

/** The stored turns as the entries the screen shows. */
export function toEntries(rows: readonly Row[]): ChatEntry[] {
  const times = timesOf(rows)
  const entries: ChatEntry[] = []
  const announced = new Set<string>()
  let origin: ReturnType<typeof readOrigin>['origin']

  for (const message of threadToUIMessages(rows)) {
    const at = times.get(message.id)
    const when = at === undefined ? {} : { at }
    const parts = message.parts as readonly Part[]
    const text = parts
      .flatMap((part) => (part.type === 'text' && typeof part.text === 'string' ? [part.text] : []))
      .join('\n\n')
      .trim()

    if (message.role === 'user') {
      const read = readOrigin(text)
      origin = read.origin
      if (read.text === '') continue
      if (origin === undefined) entries.push({ id: message.id, from: 'person', text, ...when })
      else if (origin.kind === 'owner') {
        // A turn that a restart asked again is still one message.
        const { turn = message.id } = origin
        if (!announced.has(turn)) {
          entries.push({ id: message.id, from: 'person', text: read.text, ...when })
        }
        announced.add(turn)
      } else if (origin.kind === 'bot') {
        const { name } = origin
        entries.push({ id: message.id, from: 'teammate', name, text: read.text, ...when })
      }
      // Work from the board. A turn that a restart asked again, or that a judge sent back, is still one.
      else if (origin.about !== undefined && !announced.has(origin.about)) {
        announced.add(origin.about)
        const { name, about } = origin
        entries.push({ id: message.id, from: 'teammate', name, text: about, ...when })
      }
      // The prompt of a routine or of the room is the app talking to the bot; the owner reads the answer.
      continue
    }

    // What was said in the room is read there.
    if (origin?.kind === 'room') continue

    const work = parts.flatMap((part) => workOf(part) ?? [])
    const answer = origin?.kind === 'routine' ? text.replace(ENDS, '') : text
    const said = answer.replaceAll(SILENT, '').trim()
    // A routine that watches something would fill the conversation with every look at it.
    const isQuiet =
      origin?.kind === 'routine' &&
      text !== '' &&
      said === '' &&
      work.every(({ did }) => LOOKED.includes(did))
    if (work.length > 0 && !isQuiet) {
      const items = work.map(({ item }) => item)
      entries.push({
        id: `${message.id}-work`,
        from: 'work',
        summary: summaryOf(work),
        items,
        ...when,
      })
    }
    if (said !== '') {
      const asked = origin?.kind === 'routine' ? { routine: origin.name } : {}
      entries.push({ id: message.id, from: 'bot', text: said, ...when, ...asked })
    }
  }
  return entries
}

export function readRows(sessionId: string): readonly Row[] {
  // A line cut short by a crash costs that line, not the conversation.
  const file = transcriptOf(sessionId, process.cwd())
  const history = readThreadHistoryFile(file, { skipMalformed: true })
  if (history.state === 'unreadable') {
    throw new Error(`The conversation could not be read: ${history.reason ?? 'unknown reason'}`)
  }
  return history.messages
}

const blocksOf = (row: Row): Row[] => {
  const content = isRow(row.message) ? row.message.content : undefined
  if (typeof content === 'string') return [{ type: 'text', text: content }]
  return Array.isArray(content) ? content.filter(isRow) : []
}
const textOf = (row: Row) =>
  blocksOf(row)
    .flatMap((block) =>
      block.type === 'text' && typeof block.text === 'string' ? [block.text] : [],
    )
    .join('\n\n')
    .trim()
const isPrompt = (row: Row) => row.type === 'user' && textOf(row) !== ''

/** The last word of a turn, from the rows after its prompt. An answer that calls a tool is not it. */
function lastWordIn(own: readonly Row[]): Row | undefined {
  const last = own.findLast((row) => row.type === 'user' || row.type === 'assistant')
  if (last?.type !== 'assistant') return undefined
  return blocksOf(last).some((block) => block.type === 'tool_use') ? undefined : last
}

/** Whether the owner wrote the last message, on screen or in a chat app. */
export function ownerWrote(rows: readonly Row[]): boolean {
  const last = rows.findLast(isPrompt)
  if (last === undefined) return false
  const kind = readOrigin(textOf(last)).origin?.kind
  return kind === undefined || kind === 'owner'
}

/** The tools called in a turn that has not ended, which goes on after a yes or a restart. */
export function toolsOfOpenTurn(rows: readonly Row[]): string[] {
  const own = rows.slice(rows.findLastIndex(isPrompt) + 1)
  if (lastWordIn(own) !== undefined) return []
  return own
    .flatMap(blocksOf)
    .flatMap((block) => (block.type === 'tool_use' ? [String(block.name)] : []))
}

/** The text of what a tool answered. */
export const wordsIn = (content: unknown): string => {
  if (typeof content === 'string') return content
  const blocks = Array.isArray(content) ? content.filter(isRow) : []
  return blocks.flatMap((one) => (typeof one.text === 'string' ? [one.text] : [])).join('\n')
}

/** What the tools that `picks` names answered, in the last turn that has such an answer. */
export function latestAnswersOf(rows: readonly Row[], picks: (tool: string) => boolean): string[] {
  let latest: string[] = []
  let own: string[] = []
  const picked = new Set<unknown>()
  for (const row of rows) {
    if (isPrompt(row)) own = []
    for (const block of blocksOf(row)) {
      if (block.type === 'tool_use' && picks(String(block.name))) picked.add(block.id)
      if (block.type !== 'tool_result' || !picked.has(block.tool_use_id)) continue
      own.push(wordsIn(block.content))
      latest = own
    }
  }
  return latest
}

/**
 * How far the turn named `turn` got, from what the conversation keeps of it. `decided`: the owner
 * answered a request in it, so the rest of it is a turn of the screen.
 */
export function turnIn(
  rows: readonly Row[],
  turn: string,
): { state: 'absent' } | { state: 'open'; decided: boolean } | { state: 'answered'; text: string } {
  const start = rows.findLastIndex(
    (row) => isPrompt(row) && readOrigin(textOf(row)).origin?.turn === turn,
  )
  if (start === -1) return { state: 'absent' }
  const after = rows.slice(start + 1)
  const next = after.findIndex(isPrompt)
  const own = next === -1 ? after : after.slice(0, next)
  const last = lastWordIn(own)
  if (last !== undefined) return { state: 'answered', text: textOf(last) }
  return { state: 'open', decided: own.some((row) => row.subtype === 'tool_decisions') }
}

/** The files the bot gave its owner in the turn named `turn`. */
export function givenIn(rows: readonly Row[], turn: string): string[] {
  const given: string[] = []
  let isInTurn = false
  for (const message of threadToUIMessages(rows)) {
    const parts = message.parts as readonly Part[]
    if (message.role === 'user') {
      const said = parts.find((part) => part.type === 'text')?.text
      if (typeof said === 'string') isInTurn = readOrigin(said).origin?.turn === turn
    } else if (isInTurn) {
      given.push(
        ...parts.flatMap((part) => {
          const work = workOf(part)
          return work?.did === 'gave' ? [work.item.label] : []
        }),
      )
    }
  }
  return [...new Set(given)]
}

/** The name of the turn the conversation ended in, when it has one. */
export function turnOf(rows: readonly Row[]): string | undefined {
  const asked = threadToUIMessages(rows).findLast((one) => one.role === 'user')
  const said = (asked?.parts ?? []) as readonly Part[]
  const text = said.find((one) => one.type === 'text')?.text
  return typeof text === 'string' ? readOrigin(text).origin?.turn : undefined
}

/** What the tool call `toolUseId` was asked to do. */
export function inputOf(rows: readonly Row[], toolUseId: string): Row {
  for (const message of threadToUIMessages(rows)) {
    for (const part of message.parts as readonly Part[]) {
      if (part.toolCallId === toolUseId && isRow(part.input)) return part.input
    }
  }
  return {}
}

export async function deleteConversation(sessionId: string): Promise<void> {
  if (readRows(sessionId).length === 0) return
  await deleteSession(sessionId, { cwd: process.cwd(), force: true })
}
