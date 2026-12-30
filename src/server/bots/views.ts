import type { BotRow, BotView, ChatEntry, TeamView } from '../../shared/bots.js'
import { lastBackup } from '../backup/backups.js'
import { modelConnection } from '../model/connection.js'
import { activityNow } from './activity.js'
import { isWorking } from './agent.js'
import { channelsOf } from './channels.js'
import { appsOf } from './apps.js'
import { requestsOf } from './approvals.js'
import { assistantsOf } from './assistants.js'
import { browserRulesOf, isBrowserWaiting } from './browser-approvals.js'
import { codingOf } from './code.js'
import { readRows, toEntries } from './conversation.js'
import { memoriesOf } from './memory.js'
import { pendingOf } from './requests.js'
import { routinesOf } from './routines.js'
import { skillsFor } from './skills.js'
import { type Bot, exampleOf, readTeam } from './team.js'
import { usageOf } from './usage.js'
import { canHear } from './voice.js'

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
  const activity = !waiting && busy === 'working' ? activityNow(bot.handle) : undefined
  return {
    handle: bot.handle,
    version: bot.version,
    profile: bot.profile,
    ...(bot.madeFrom === undefined ? {} : { madeFrom: bot.madeFrom }),
    state: waiting ? 'waiting' : busy,
    ...(activity === undefined ? {} : { activity }),
    ...(last === undefined ? {} : { lastMessage: last.text }),
    ...(last?.at === undefined ? {} : { lastMessageAt: last.at }),
    unread: unreadIn(entries, bot.readAt),
  }
}

export async function teamView(): Promise<TeamView> {
  const backup = lastBackup()
  const [team, model] = await Promise.all([readTeam(), modelConnection.current()])
  return {
    bots: await Promise.all(team.bots.map(rowOf)),
    rules: team.rules,
    autopilot: team.autopilot,
    ...(model === undefined ? {} : { model }),
    ...(team.backupModel ? { backupModel: team.backupModel } : {}),
    spendLimitUsd: team.spendLimitUsd ?? 0,
    ...(team.timezone === undefined ? {} : { timezone: team.timezone }),
    spentUsd: (await usageOf()).costUsd,
    ...(backup === undefined ? {} : { backup }),
  }
}

export async function botView(bot: Bot): Promise<BotView> {
  const rows = readRows(bot.sessionId)
  const coding = codingOf(bot.handle)
  const examples = exampleOf(bot)
  return {
    hears: canHear(),
    handle: bot.handle,
    sessionId: bot.sessionId,
    examples: examples.length,
    entries: [...examples, ...toEntries(rows)],
    requests: await pendingOf(bot),
    routines: await routinesOf(bot.handle),
    memories: await memoriesOf(bot.handle),
    apps: await appsOf(bot.handle),
    skills: await skillsFor(bot.handle),
    usage: await usageOf(bot.sessionId),
    browser: bot.browser ?? false,
    browserRules: await browserRulesOf(bot.handle),
    channels: await channelsOf(bot.handle),
    assistants: await assistantsOf(bot.handle),
    ...(coding === undefined ? {} : { coding }),
  }
}
