import type { BotRow, BotView, ChatEntry, ChatView, TeamView } from '../../shared/bots.js'
import { lastBackup } from '../backup/backups.js'
import { modelConnection } from '../model/connection.js'
import { activityNow } from './activity.js'
import { isAnswering, isWaiting } from './agent.js'
import { channelsOf } from './channels.js'
import { appsOf } from './apps.js'
import { assistantsOf } from './assistants.js'
import { browserRulesOf, isBrowserIn } from './browser-approvals.js'
import { codingOf } from './code.js'
import { readRows, toEntries } from './conversation.js'
import { withMarks } from './marks.js'
import { memoriesOf } from './memory.js'
import { pendingOf } from './requests.js'
import { lastSaid } from './room.js'
import { routinesOf } from './routines.js'
import { skillsFor } from './skills.js'
import { type Bot, exampleOf, readTeam, sessionsOf } from './team.js'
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

/** What a bot does in one conversation. */
async function stateOf(bot: Bot): Promise<BotRow['state']> {
  if (await isWaiting(bot)) return 'waiting'
  return isAnswering(bot.sessionId) ? 'working' : 'idle'
}

/** How much of the first message names a conversation. */
const TITLE_LENGTH = 60

function chatsOf(bot: Bot): Promise<ChatView[]> {
  const beside = new Set(bot.chats?.map((one) => one.sessionId))
  return Promise.all(
    sessionsOf(bot).map(async (id): Promise<ChatView> => {
      const first = beside.has(id)
        ? toEntries(readRows(id)).find((one) => one.from === 'person')
        : undefined
      return {
        id,
        main: !beside.has(id),
        ...(first === undefined ? {} : { title: first.text.slice(0, TITLE_LENGTH) }),
        state: await stateOf({ ...bot, sessionId: id }),
      }
    }),
  )
}

async function rowOf(bot: Bot): Promise<BotRow> {
  const entries = toEntries(readRows(bot.sessionId))
  const last = [...exampleOf(bot), ...entries]
    .flatMap((one) => (one.from === 'work' ? [] : [one]))
    .at(-1)
  const states = await Promise.all(
    sessionsOf(bot).map((sessionId) => stateOf({ ...bot, sessionId })),
  )
  const state = (['waiting', 'working'] as const).find((one) => states.includes(one)) ?? 'idle'
  const activity = state === 'working' ? activityNow(bot.handle) : undefined
  return {
    handle: bot.handle,
    version: bot.version,
    profile: bot.profile,
    ...(bot.madeFrom === undefined ? {} : { madeFrom: bot.madeFrom }),
    ...(bot.folder ? { folder: bot.folder } : {}),
    state,
    ...(activity === undefined ? {} : { activity }),
    ...(last === undefined ? {} : { lastMessage: last.text }),
    ...(last?.at === undefined ? {} : { lastMessageAt: last.at }),
    unread: unreadIn(entries, bot.readAt),
  }
}

export async function teamView(): Promise<TeamView> {
  const backup = lastBackup()
  const [team, model, roomLast] = await Promise.all([
    readTeam(),
    modelConnection.current(),
    lastSaid(),
  ])
  return {
    bots: await Promise.all(team.bots.map(rowOf)),
    rules: team.rules,
    autopilot: team.autopilot,
    ...(roomLast === undefined ? {} : { roomLast }),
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
    chats: await chatsOf(bot),
    examples: examples.length,
    entries: [...examples, ...(await withMarks(bot.sessionId, toEntries(rows)))],
    // One from the browser shows in the conversation it came from.
    requests: (await pendingOf(bot)).filter((one) => one.browser !== true || isBrowserIn(bot)),
    routines: await routinesOf(bot.handle),
    memories: await memoriesOf(bot.handle),
    apps: await appsOf(bot.handle),
    skills: await skillsFor(bot.handle),
    usage: await usageOf(sessionsOf(bot)),
    browser: bot.browser ?? false,
    browserRules: await browserRulesOf(bot.handle),
    channels: await channelsOf(bot.handle),
    assistants: await assistantsOf(bot.handle),
    ...(coding === undefined ? {} : { coding }),
  }
}
