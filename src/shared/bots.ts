import type { ChannelView } from './channels.js'
import type { BotFaceActivity, BotFaceLook } from 'loopzero-ui'

/** What the owner writes about a bot. The same fields the Profile tab edits. */
export interface BotProfile {
  name: string
  /** One line: what the bot is for. */
  role: string
  /** What the bot is in the team, in a word or two. Absent: the job it was picked by. */
  jobTitle?: string
  /** How the bot sounds. */
  voice: string
  instructions: string
  face: BotFaceLook
  enabled: boolean
  /** `provider/model`. Empty or absent: the model of the whole app. */
  model?: string
}

/** One thing a bot did while answering: a page it read, a post it published. */
export interface WorkItem {
  id: string
  label: string
  detail?: string
  href?: string
}

/** What the owner can answer a message with, without writing. */
export const REACTIONS = ['👍', '❤️', '😄', '🎉', '👎'] as const

type Said =
  | { id: string; from: 'person'; text: string; at?: string }
  | {
      id: string
      from: 'bot'
      text: string
      at?: string
      /** The routine that asked for it, when the owner did not. */
      routine?: string
    }
  /** A question from another bot of the team. */
  | { id: string; from: 'teammate'; name: string; text: string; at?: string }
  | { id: string; from: 'work'; summary: string; items: WorkItem[]; at?: string }

/** One line of a conversation, with what the owner left on it. */
export type ChatEntry = Said & { reaction?: string; pinned?: boolean }

/** Something a bot may not do until the owner says yes. */
export interface PendingRequest {
  id: string
  question: string
  /** What it is about, in a few words. */
  subject: string
  /** Exactly what will be done, as Markdown, so the owner approves the thing and not a summary. */
  preview: string
  /** On: a page in the browser of the bot wants to send it. */
  browser?: boolean
}

/** What the browser of a bot sends without asking, and what it did not let pages send by themselves. */
export interface BrowserRules {
  /** As `POST example.com/search`, or `LIVE example.com` for a live connection. */
  allowed: string[]
  stopped: { what: string; times: number }[]
}

/** One time a routine ran. */
export interface RoutineRun {
  state: 'running' | 'done' | 'failed'
  at: string
  error?: string
}

export interface RoutineView {
  id: string
  instruction: string
  schedule: string
  timezone?: string
  enabled: boolean
  /** The address that starts it, for a routine that does not follow the clock. */
  link?: string
  /** The latest first. */
  runs: RoutineRun[]
}

/** A routine of any bot, for the agenda of the team. */
export interface ScheduledRoutine extends RoutineView {
  handle: string
  /** When it runs next. Absent: it is paused, or waits for its link to be called. */
  nextAt?: string
}

/** A file in the folder of a bot. */
export interface FileView {
  handle: string
  name: string
  bytes: number
  changedAt: string
}

/** An app the bot may use, over MCP. */
export interface AppView {
  id: string
  name: string
  url: string
  tools: string[]
  /** The tools that only read, in the app's own word. */
  reads: string[]
  /** On: every use waits for the owner. */
  asks: boolean
  /** On: a tool of `reads` does not wait. */
  readsFreely: boolean
  /** On: the owner has to sign in again before the bot can use it. */
  signedOut: boolean
}

/** A personal assistant of the owner, of any product that speaks A2A. */
export interface AssistantView {
  id: string
  name: string
  url: string
  /** On: every piece of work waits for the owner. */
  asks: boolean
}

/** What a bot used in the last days. */
export interface UsageView {
  days: number
  turns: number
  tokens: number
  costUsd: number
  /** Turns with no price, such as the ones on a ChatGPT plan. */
  unpriced: number
}

/** What the whole team used, and what each bot did. */
export interface TeamUsageView extends UsageView {
  bots: (UsageView & { handle: string })[]
}

/** A way of working somebody wrote down. The whole team shares it. */
export interface SkillView {
  id: string
  name: string
  description: string
  instructions: string
  /** Off: this bot does without it. */
  on: boolean
}

export interface MemoryView {
  id: string
  text: string
  learnedAt: string
}

/** Something said in the room the whole team is in. */
export interface RoomEntry {
  id: string
  /** The bot that said it. Absent: the owner. */
  handle?: string
  text: string
  at: string
}

export interface RoomView {
  entries: RoomEntry[]
  /** The bots writing right now. */
  working: string[]
}

/** A piece of work on the board of the team. */
export interface TaskView {
  id: string
  title: string
  details: string
  /** The bot that does it. */
  to: string
  /** The bot that asked for it. Absent: the owner. */
  from?: string
  state: 'working' | 'waiting' | 'done' | 'failed' | 'canceled'
  /** The bot whose turn it is: the one that does it, or the one that is told the result. */
  on: string
  /** What came out of it, or why it did not. */
  outcome?: string
  updatedAt: string
}

/** One row of the team list. */
export interface BotRow {
  handle: string
  /** The version of the profile in use. */
  version: number
  profile: BotProfile
  /** The ready-made bot it came from, so the gallery can mark it as added. */
  madeFrom?: string
  /** The folder of the list it is in. Absent: it is in none. */
  folder?: string
  state: 'idle' | 'working' | 'waiting'
  /** What its face acts out while it works. Absent: it is thinking, or writing its answer. */
  activity?: BotFaceActivity
  lastMessage?: string
  lastMessageAt?: string
  unread: number
}

/** A model the owner can pick, and the account it runs on. */
/** The backups an installed app makes of itself. */
export interface BackupView {
  /** The day of the last whole one, such as `2026-12-30`. */
  day: string | undefined
  /** Why the one of today was not made. */
  problem?: string
}

export interface TeamView {
  bots: BotRow[]
  rules: string
  autopilot: boolean
  /** The last thing said in the room of the team. */
  roomLast?: RoomEntry
  /** The model of a bot that names none. Absent: the owner connected none yet. */
  model?: string
  /** The model that answers when the one of a bot fails. */
  backupModel?: string
  /** The most the turns of the last 30 days may cost. 0: no limit. */
  spendLimitUsd: number
  /** What they cost so far, without the turns that have no price. */
  spentUsd: number
  backup?: BackupView
  /** Where the owner was when they last had LoopBot open. */
  timezone?: string
}

/** What LoopCode does for a bot now. */
export interface CodingView {
  repository: string
  /** In its own words, such as the command it runs. */
  step: string
}

/** An app a bot made, in its version in use. */
export interface MadeApp {
  id: string
  title: string
  version: number
  /** When this version was made. */
  at: string
  /** The bot that made it. */
  handle: string
}
export interface MadeAppDetails extends MadeApp {
  /** All of them, the latest first. */
  versions: MadeApp[]
}

/** One of the conversations with a bot. */
export interface ChatView {
  id: string
  /** The one its routines, tasks and chat apps use. It has no title. */
  main: boolean
  /** How it began. Absent: nothing was said yet. */
  title?: string
  state: BotRow['state']
}

/** Everything the open bot shows. */
export interface BotView {
  /** Whether a connected account turns speech into text. */
  hears: boolean
  handle: string
  /** The open conversation. */
  sessionId: string
  /** All of them, the main one first and then the latest. */
  chats: ChatView[]
  /** How many of the first entries are the example the app ships with. */
  examples: number
  entries: ChatEntry[]
  requests: PendingRequest[]
  routines: RoutineView[]
  memories: MemoryView[]
  apps: AppView[]
  skills: SkillView[]
  usage: UsageView
  /** Absent: LoopCode is not working for this bot. */
  coding?: CodingView
  /** On: the bot has a browser of its own. */
  browser: boolean
  browserRules: BrowserRules
  /** The personal assistants it gives work to. */
  assistants: AssistantView[]
  /** The chat apps the owner put the bot in. */
  channels: ChannelView[]
}
