import type { BotRow, BotView, ChatEntry, PendingRequest, TeamView } from '../../shared/bots.js'
import { modelConnection } from '../model/connection.js'
import { isWorking } from './agent.js'
import { channelsOf } from './channels.js'
import { appsOf, appToolOf } from './apps.js'
import { requestsOf } from './approvals.js'
import { browserRequestsOf, browserRulesOf, isBrowserWaiting } from './browser-approvals.js'
import { codingOf } from './code.js'
import { inputOf, readRows, toEntries } from './conversation.js'
import { loopClawOf } from './loopclaw.js'
import { memoriesOf } from './memory.js'
import { routinesOf } from './routines.js'
import { skillsFor } from './skills.js'
import { type Bot, exampleOf, readTeam } from './team.js'
import { usageOf } from './usage.js'

/** What arrived without the owner asking and was not seen: a routine's report, a teammate's question. */
function unreadIn(entries: readonly ChatEntry[], readAt: string): number {
  return entries.filter(
    (one) =>
      (one.from === 'teammate' || (one.from === 'bot' && one.routine !== undefined)) &&
      one.at !== undefined &&
      one.at > readAt,
  ).length
}

async function rowOf(bot: Bot): Promise<BotRow> {
  const entries = toEntries(readRows(bot.sessionId))
  const last = [...exampleOf(bot), ...entries]
    .flatMap((one) => (one.from === 'work' ? [] : [one]))
    .at(-1)
  const waiting = isBrowserWaiting(bot.handle) || (await requestsOf(bot.sessionId)).length > 0
  const busy = isWorking(bot.handle) ? 'working' : 'idle'
  return {
    handle: bot.handle,
    version: bot.version,
    profile: bot.profile,
    ...(bot.madeFrom === undefined ? {} : { madeFrom: bot.madeFrom }),
    state: waiting ? 'waiting' : busy,
    ...(last === undefined ? {} : { lastMessage: last.text }),
    ...(last?.at === undefined ? {} : { lastMessageAt: last.at }),
    unread: unreadIn(entries, bot.readAt),
  }
}

export async function teamView(): Promise<TeamView> {
  const [team, model] = await Promise.all([readTeam(), modelConnection.current()])
  return {
    bots: await Promise.all(team.bots.map(rowOf)),
    rules: team.rules,
    autopilot: team.autopilot,
    ...(model === undefined ? {} : { model }),
  }
}

function previewOf(toolName: string, input: Record<string, unknown>) {
  const { title, body } = input
  if (typeof title === 'string' && typeof body === 'string') {
    return { subject: title, preview: body }
  }
  const json = JSON.stringify(input, null, 2)
  return {
    subject: appToolOf(toolName)?.tool ?? toolName,
    preview: ['```json', json, '```'].join('\n'),
  }
}

export async function botView(bot: Bot): Promise<BotView> {
  const rows = readRows(bot.sessionId)
  const loopclaw = await loopClawOf(bot.handle)
  const coding = codingOf(bot.handle)
  const examples = exampleOf(bot)
  const requests: PendingRequest[] = (await requestsOf(bot.sessionId)).map((one) => ({
    id: one.approvalId,
    question: one.question ?? `Allow ${one.toolName}?`,
    ...previewOf(one.toolName, inputOf(rows, one.toolUseId)),
  }))
  return {
    handle: bot.handle,
    sessionId: bot.sessionId,
    examples: examples.length,
    entries: [...examples, ...toEntries(rows)],
    requests: [...requests, ...browserRequestsOf(bot.handle)],
    routines: await routinesOf(bot.handle),
    memories: await memoriesOf(bot.handle),
    apps: await appsOf(bot.handle),
    skills: await skillsFor(bot.handle),
    usage: await usageOf(bot.sessionId),
    browser: bot.browser ?? false,
    browserRules: await browserRulesOf(bot.handle),
    channels: await channelsOf(bot.handle),
    ...(loopclaw === undefined ? {} : { loopclaw }),
    ...(coding === undefined ? {} : { coding }),
  }
}
