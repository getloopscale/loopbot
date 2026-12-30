import type { UIMessage } from 'loopzero/client'

import { activityOf } from '../../shared/activity'
import { FILE_TOOLS } from '../../shared/files'

type Part = UIMessage['parts'][number]

const isTool = ({ type }: Part) => type === 'dynamic-tool' || type.startsWith('tool-')
const FINISHED = ['output-available', 'output-error', 'output-denied']

/** The reply without its tool calls and its reasoning, which the stored conversation leaves out too. */
export function spokenOf(message: UIMessage): UIMessage {
  return {
    ...message,
    parts: message.parts.filter((part) => !isTool(part) && part.type !== 'reasoning'),
  }
}

export const textOf = (message: UIMessage): string =>
  message.parts.flatMap(({ type, text }) => (type === 'text' ? [String(text)] : [])).join('')

const nameOf = (part: Part) => String(part.toolName ?? part.type.replace(/^tool-/, ''))

/** What a tool call is, in the owner's words. */
function wordsFor(part: Part): string {
  const name = nameOf(part)
  const input = (part.input ?? {}) as Record<string, unknown>
  if (name === 'web_fetch') {
    const url = String(input.url ?? '')
    return URL.canParse(url) ? `Reading ${new URL(url).hostname}` : 'Reading a page'
  }
  if (FILE_TOOLS.includes(name)) {
    return typeof input.path === 'string' ? `Opening ${input.path}` : 'Opening a file'
  }
  if (name === 'web_search') return 'Searching the web'
  if (name === 'remember') return 'Writing it down'
  if (name === 'ask_teammate') {
    return typeof input.name === 'string' ? `Asking ${input.name}` : 'Asking a teammate'
  }
  if (name === 'hand_over_task') {
    return typeof input.name === 'string' ? `Handing it to ${input.name}` : 'Handing it over'
  }
  if (name.startsWith('assistant_')) return `Asking ${name.slice('assistant_'.length)}`
  if (name === 'write_code') return 'Writing code with LoopCode'
  if (name === 'publish_post') return 'Preparing the post'
  if (name.startsWith('mcp_browser_')) return 'Using the computer'
  return 'Using an app'
}

/** What the bot is doing while a tool runs, or nothing when it is thinking or writing. */
export function doingIn(message: UIMessage | undefined) {
  const last = message?.parts.filter(isTool).at(-1)
  if (last === undefined || FINISHED.includes(String(last.state))) return undefined
  return { words: wordsFor(last), activity: activityOf(nameOf(last)) }
}
