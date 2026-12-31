import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { type AgentConfig, AgentConflictError, defineAgentStore } from 'loopzero-agent-store'
import { createSqliteAgentStorage } from 'loopzero-agent-store/sqlite'
import { AgentBuilder } from 'loopzero-agents'
import type { BotFaceLook } from 'loopzero-ui/bot-face'
import { z } from 'zod'

import type { BotProfile } from '../../shared/bots.js'
import { findReadyMade, type ReadyMadeBot } from '../../shared/ready-made.js'
import { DATA_DIR, jsonFile } from './store.js'

/** The look is drawn by the component library, which draws its default for a value it does not know. */
const faceSchema = z.custom<BotFaceLook>((value) => typeof value === 'object' && value !== null)

export const profileSchema = z.object({
  name: z.string().trim().min(1).max(60),
  role: z.string().trim().max(200),
  jobTitle: z.string().trim().max(30).optional(),
  voice: z.string().max(500),
  instructions: z.string().max(10_000),
  face: faceSchema,
  enabled: z.boolean(),
  model: z.string().trim().max(200).optional(),
})

/** What a version of a bot holds. Whether the bot is on is not part of it. */
const versionedSchema = profileSchema.omit({ enabled: true })
type Versioned = z.infer<typeof versionedSchema>

/** What the team keeps about a bot beside its versions. */
const rowSchema = z.object({
  handle: z.string(),
  /** New for every bot, so a bot added again does not inherit an old conversation. */
  sessionId: z.string(),
  /** The conversations beside the main one, the latest first. */
  chats: z.array(z.object({ sessionId: z.string(), startedAt: z.string() })).optional(),
  madeFrom: z.string().optional(),
  /** When the owner last had this conversation open. */
  readAt: z.string(),
  /** On: the bot has a browser of its own. */
  browser: z.boolean().optional(),
  /** The folder of the owner's list it is in. */
  folder: z.string().optional(),
  enabled: z.boolean(),
})
type BotOfTeam = z.infer<typeof rowSchema>

/** A bot with the version of its profile that is in use. */
export interface Bot extends Omit<BotOfTeam, 'enabled'> {
  /** The id of its main conversation, when `sessionId` may be another. */
  mainId?: string
  version: number
  profile: BotProfile
}

const teamSchema = z.object({
  bots: z.array(rowSchema),
  rules: z.string(),
  /** On: `publish_post` runs without asking. */
  autopilot: z.boolean(),
  /** The model that answers when the one of a bot fails before it said or did anything. */
  backupModel: z.string().optional(),
  /** The most the turns of the last 30 days may cost before no bot starts another. 0: no limit. */
  spendLimitUsd: z.number().optional(),
  /** Where the owner is, such as `America/Sao_Paulo`, as their browser says. */
  timezone: z.string().optional(),
})
export type Team = Omit<z.infer<typeof teamSchema>, 'bots'> & { bots: Bot[] }

export const ORIGINAL_RULES =
  'Say where every number comes from.\nSay so when you do not know something.'

mkdirSync(DATA_DIR, { recursive: true })
const storage = createSqliteAgentStorage({ path: join(DATA_DIR, 'agents.db') })

/** Every version of every bot's profile. The one in use is read when a turn starts. */
export const agents = defineAgentStore({
  storage,
  // The model of a bot that names none is the one the owner connected, which `agent.ts` fills in.
  base: AgentBuilder.create()
    .model('openrouter/openrouter/free')
    .system(
      "You are a bot on a small team that works for one person, the owner. Answer in the owner's language. Never say you did something a tool did not do.",
    )
    .build(),
  models: 'any',
})

/** A profile as a stored version: the text a turn gets, and the fields the owner edits. */
function configOf(profile: Versioned): AgentConfig {
  const { name, role, voice, instructions, model } = profile
  const sections = [
    ['Your job', role],
    ['How you sound', voice],
    ['Instructions', instructions],
  ]
  const text = sections
    .filter(([, body]) => body?.trim())
    .map(([title, body]) => `## ${title}\n${body}`)
  return {
    instructions: [`Your name is ${name}.`, ...text].join('\n\n'),
    details: JSON.parse(JSON.stringify(versionedSchema.parse(profile))),
    ...(model ? { model } : {}),
  }
}

async function botOf({ enabled, ...row }: BotOfTeam): Promise<Bot> {
  const active = await storage.getVersion(row.handle, 'active')
  if (active === undefined) throw new Error(`The bot ${row.handle} has no version in use.`)
  return {
    ...row,
    version: active.version,
    profile: { ...versionedSchema.parse(active.config.details), enabled },
  }
}

const file = jsonFile<z.infer<typeof teamSchema>>('team.json', teamSchema, () => ({
  // The owner chooses the first bot, by its job.
  bots: [],
  rules: ORIGINAL_RULES,
  autopilot: false,
}))

export async function readTeam(): Promise<Team> {
  const team = await file.read()
  return { ...team, bots: await Promise.all(team.bots.map(botOf)) }
}

export async function findBot(handle: string): Promise<Bot | undefined> {
  return (await readTeam()).bots.find((one) => one.handle === handle)
}

export async function findBotBySession(sessionId: string): Promise<Bot | undefined> {
  return (await readTeam()).bots.flatMap((one) => chatOf(one, sessionId) ?? []).at(0)
}

/** The conversations of a bot, the main one first. Routines, tasks and chat apps use the main one. */
export const sessionsOf = ({ sessionId, mainId = sessionId, chats = [] }: Bot): string[] => [
  mainId,
  ...chats.map((one) => one.sessionId),
]

/** `bot` in one of its conversations: its main one, unless `sessionId` names another. */
export function chatOf(bot: Bot, sessionId: string | undefined): Bot | undefined {
  if (sessionId === undefined) return bot
  return sessionsOf(bot).includes(sessionId)
    ? { ...bot, sessionId, mainId: bot.sessionId }
    : undefined
}

/** Start another conversation with a bot. */
export async function addChat(handle: string): Promise<string> {
  const sessionId = `bot-${crypto.randomUUID()}`
  const chat = { sessionId, startedAt: new Date().toISOString() }
  await changeChats(handle, (chats) => [chat, ...chats])
  return sessionId
}

export const removeChat = (handle: string, sessionId: string): Promise<void> =>
  changeChats(handle, (chats) => chats.filter((one) => one.sessionId !== sessionId))

type Chats = NonNullable<BotOfTeam['chats']>
async function changeChats(handle: string, change: (chats: Chats) => Chats): Promise<void> {
  await file.update((team) => ({
    ...team,
    bots: team.bots.map((one) =>
      one.handle === handle ? { ...one, chats: change(one.chats ?? []) } : one,
    ),
  }))
}

/** `Night Owl` is `night-owl`, and `night-owl-2` when that one is taken. */
export function freeHandle(name: string, taken: readonly string[]): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/\p{Mark}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'bot'
  if (!taken.includes(base)) return base
  let count = 2
  while (taken.includes(`${base}-${count}`)) count += 1
  return `${base}-${count}`
}

export async function addBot(profile: BotProfile, madeFrom?: string): Promise<string> {
  let handle = ''
  await file.update(async (team) => {
    // A handle an interrupted add left in the store is not free either.
    const taken = [
      ...team.bots.map((one) => one.handle),
      ...(await agents.list()).map(({ id }) => id),
    ]
    handle = freeHandle(profile.name, taken)
    await agents.create({ id: handle, config: configOf(profile) })
    await agents.activate(handle, 1)
    const bot = {
      handle,
      sessionId: `bot-${crypto.randomUUID()}`,
      ...(madeFrom === undefined ? {} : { madeFrom }),
      readAt: new Date().toISOString(),
      enabled: profile.enabled,
    }
    return { ...team, bots: [...team.bots, bot] }
  })
  return handle
}

/**
 * Save an edited profile as the version in use. With `basedOn`, the version the owner had on screen, an
 * edit from an older one is refused instead of undoing the newer.
 */
export async function saveProfile(
  handle: string,
  profile: BotProfile,
  basedOn?: number,
): Promise<void> {
  const config = configOf(profile)
  const active = await storage.getVersion(handle, 'active')
  if (!isDeepStrictEqual(config, active?.config)) {
    const latest = await storage.getVersion(handle, 'latest')
    if (basedOn !== undefined && basedOn !== active?.version) {
      throw new AgentConflictError(
        `Version ${active?.version} of "${handle}" was saved after version ${basedOn}.`,
        handle,
      )
    }
    const { version } = await agents.update(handle, {
      config,
      ...(latest === undefined ? {} : { basedOn: latest.version }),
    })
    await agents.activate(handle, version)
  }
  await changeBot(handle, { enabled: profile.enabled })
}

export async function changeBot(
  handle: string,
  change: Partial<Pick<BotOfTeam, 'readAt' | 'browser' | 'enabled' | 'folder'>>,
): Promise<void> {
  await file.update((team) => ({
    ...team,
    bots: team.bots.map((one) => (one.handle === handle ? { ...one, ...change } : one)),
  }))
}

export async function removeBot(handle: string): Promise<void> {
  await file.update((team) => ({
    ...team,
    bots: team.bots.filter((one) => one.handle !== handle),
  }))
  await agents.remove(handle)
}

export async function changeTeam(
  change: Partial<Pick<Team, 'rules' | 'autopilot' | 'backupModel' | 'spendLimitUsd' | 'timezone'>>,
) {
  await file.update((team) => ({ ...team, ...change }))
}

/** The example a ready-made bot opens its main conversation with. */
export function exampleOf(bot: Bot): NonNullable<ReadyMadeBot['example']> {
  if (bot.chats?.some((one) => one.sessionId === bot.sessionId) === true) return []
  return (bot.madeFrom === undefined ? undefined : findReadyMade(bot.madeFrom)?.example) ?? []
}
