import type { AssistantView, PendingRequest } from '../../shared/bots.js'
import { requestsOf } from './approvals.js'
import { appToolOf } from './apps.js'
import { assistantsOf, assistantToolOf } from './assistants.js'
import { browserRequestsOf } from './browser-approvals.js'
import { inputOf, readRows } from './conversation.js'
import type { Bot } from './team.js'

/** The text as it is: rendered, it could hide a part of what the owner says yes to. */
function verbatim(text: string): string {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const fence = '`'.repeat(longest + 1)
  return `${fence}text\n${text}\n${fence}`
}

/** `assistants` are the ones of the bot, for the name of the one that gets the work. */
export function previewOf(
  toolName: string,
  input: Record<string, unknown>,
  assistants: readonly AssistantView[],
) {
  const { title, body, message } = input
  const id = assistantToolOf(toolName)
  if (id !== undefined && typeof message === 'string') {
    const name = assistants.find((one) => one.id === id)?.name ?? id
    return { subject: `Work for ${name}`, preview: verbatim(message) }
  }
  if (typeof title === 'string' && typeof body === 'string') {
    return { subject: title, preview: body }
  }
  const json = JSON.stringify(input, null, 2)
  return {
    subject: appToolOf(toolName)?.tool ?? toolName,
    preview: ['```json', json, '```'].join('\n'),
  }
}

/** What a bot waits for its owner to decide, the oldest first. */
export async function pendingOf(bot: Bot): Promise<PendingRequest[]> {
  const stored = await requestsOf(bot.sessionId)
  const rows = stored.length === 0 ? [] : readRows(bot.sessionId)
  const assistants = stored.length === 0 ? [] : await assistantsOf(bot.handle)
  const requests = stored.map((one) => ({
    id: one.approvalId,
    question: one.question ?? `Allow ${one.toolName}?`,
    ...previewOf(one.toolName, inputOf(rows, one.toolUseId), assistants),
  }))
  return [...requests, ...browserRequestsOf(bot.handle)]
}

/** What a chat shows of a request. A longer one is cut, and says so. */
const MAX_PREVIEW = 1500

/** A request as the owner reads it in a chat. */
export function noticeOf(name: string, { question, subject, preview }: PendingRequest): string {
  const fence = /^`{3,}/.exec(preview)?.[0]
  const shown =
    preview.length <= MAX_PREVIEW
      ? preview
      : `${preview.slice(0, MAX_PREVIEW)}${fence === undefined ? '' : `\n${fence}`}\n\nThere is more. Open the app to read all of it.`
  return `${name} needs your yes to go on.\n\n${question}\n${subject}\n\n${shown}\n\nAnswer yes or no.`
}

/** Only the word by itself: a yes with a condition is not a yes. */
export function readAnswer(text: string): boolean | undefined {
  const word = text
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, '')
  if (['yes', 'y', 'sim', 's'].includes(word)) return true
  if (['no', 'n', 'não', 'nao'].includes(word)) return false
  return undefined
}
