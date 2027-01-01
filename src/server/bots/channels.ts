import { randomInt, randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

import { GatewayIntentBits } from 'discord.js'
import {
  type BasePlatformAdapter,
  GatewayRunner,
  inboundMessageId,
  type MessageEvent,
} from 'loopzero-gateway'
import { deliverText } from 'loopzero-gateway-agent'
import { DiscordAdapter } from 'loopzero-gateway-discord'
import { SlackAdapter } from 'loopzero-gateway-slack'
import { TelegramAdapter } from 'loopzero-gateway-telegram'
import { WhatsAppAdapter, WhatsAppBaileysBackend } from 'loopzero-gateway-whatsapp'
import { toDataURL } from 'qrcode'
import { z } from 'zod'

import { type ChannelId, CHANNELS, type ChannelView } from '../../shared/channels.js'
import { type AttachedFile, MAX_FILE_BYTES, withFiles } from '../../shared/files.js'
import { answerApproval, isAwaited, askOnce } from './agent.js'
import { approvalsOf } from './browser-approvals.js'
import { givenIn, readRows, turnOf } from './conversation.js'
import { keepFile, mediaTypeOf, readKept } from './files.js'
import { noticeOf, pendingOf, readAnswer } from './requests.js'
import { DATA_DIR, jsonFile } from './store.js'
import { findBot } from './team.js'
import { wordsIn } from './voice.js'

export const channelIdSchema = z.enum(CHANNELS.map((one) => one.id))

/** What the owner copied from the service, such as a bot token. */
export const channelKeysSchema = z.record(z.string(), z.string().trim().min(1).max(500))
type Keys = z.infer<typeof channelKeysSchema>

/** A message of the owner that was not answered yet. */
const owedSchema = z.object({
  /** Names the turn it started, so a restart goes on with it and does not ask again. */
  turn: z.string(),
  text: z.string(),
  channelId: z.string(),
  messageId: z.string(),
})
type Owed = z.infer<typeof owedSchema>

const linkSchema = z.object({
  keys: channelKeysSchema,
  /** The only person the bot listens to there, and the conversation they write in. */
  owner: z.object({ senderId: z.string(), channelId: z.string() }).optional(),
  owed: z.array(owedSchema).optional(),
  /** The request the owner was shown last there, which is the one their yes is for. */
  asked: z.string().optional(),
})
type Link = z.infer<typeof linkSchema>
type Links = Partial<Record<ChannelId, Link>>

const file = jsonFile<Record<string, Links>>(
  'channels.json',
  z.record(z.string(), z.partialRecord(channelIdSchema, linkSchema)),
  () => ({}),
)

interface Line {
  runner: GatewayRunner
  adapter: BasePlatformAdapter
  /** On screen while there is no owner: whoever writes it to the bot is the owner. */
  code: string
  owner: Link['owner']
  state: 'opening' | 'open' | 'closed'
  /** Ends the turns the line waits for when it closes. */
  closing: AbortController
}
/** The open lines, by bot and channel. On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.channels')
const shared = globalThis as { [SLOT]?: Map<string, Line> }
const lines = () => (shared[SLOT] ??= new Map())

const lineKey = (handle: string, id: ChannelId) => `${handle}/${id}`
/** The session of WhatsApp: whoever holds it is that number. */
const folderOf = (handle: string, id: ChannelId) => join(DATA_DIR, 'channels', handle, id)

const nameOf = (id: ChannelId) => CHANNELS.find((one) => one.id === id)?.name ?? id

/** Long enough to find the phone and open the menu. WhatsApp gives a new code meanwhile. */
const SCAN_MS = 5 * 60_000

/** Without the letters and digits people mix up. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newCode = () =>
  Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)])
    .join('')
    .replace(/^.{4}/, '$&-')
const bare = (code: string) => code.replace(/[^a-z0-9]/gi, '').toUpperCase()

function adapterFor(id: ChannelId, keys: Keys, folder: string): BasePlatformAdapter {
  const key = (name: string) => keys[name] ?? ''
  switch (id) {
    case 'telegram': {
      // Set only for a Bot API server you host yourself; without it, api.telegram.org answers.
      const apiBase = process.env.TELEGRAM_API_BASE
      return new TelegramAdapter({ token: key('token'), ...(apiBase ? { apiBase } : {}) })
    }
    case 'slack':
      return new SlackAdapter({ botToken: key('botToken'), appToken: key('appToken') })
    case 'discord':
      // Direct messages carry their text without the intent Discord makes you ask for.
      return new DiscordAdapter({
        token: key('token'),
        intents: [GatewayIntentBits.Guilds, GatewayIntentBits.DirectMessages],
      })
    case 'whatsapp':
      return WhatsAppAdapter.fromBaileys({
        sessionDir: join(folder, 'session'),
        connectTimeoutMs: SCAN_MS,
        // The screen reads the code from `pairing`. Without this it also goes to the log.
        onQr: () => {},
      })
  }
}

/**
 * Whether the bot listens to a message: from its owner, or with the code while it has none. Anyone
 * else gets nothing at all, since a number or an account can have contacts who write to it.
 */
export function listensTo(
  { owner, code }: Pick<Line, 'owner' | 'code'>,
  event: MessageEvent,
): boolean {
  // In a group, everyone would read what the bot tells its owner.
  if (event.channel.type !== 'dm') return false
  return owner === undefined ? bare(event.text) === bare(code) : event.sender.id === owner.senderId
}

/** What the bot answers to its owner without a turn. */
export async function answerTo(handle: string, event: MessageEvent): Promise<string | undefined> {
  const { text, images = [], files = [], audio } = event
  if (text.trim() === '' && images.length + files.length === 0 && audio === undefined) {
    return 'I can read text, photos and documents here, and listen to voice messages.'
  }
  if (event.text.trim() === '/start') return await greeting(handle)
  return undefined
}

const greeting = async (handle: string) =>
  `${(await findBot(handle))?.profile.name ?? 'Your bot'} here. What do you need?`

/** What came with a message, kept for the bot, and what was said in it as text. */
export async function readMessage(
  handle: string,
  { text, images = [], files = [], audio }: MessageEvent,
): Promise<{ text: string } | { problem: string }> {
  const kept: AttachedFile[] = []
  for (const file of [...images, ...files]) {
    const name = file.filename ?? 'file'
    if ((file.size ?? 0) > MAX_FILE_BYTES) return { problem: `${name} is too large for me.` }
    try {
      const bytes = await file.read()
      kept.push(await keepFile(handle, { name: file.filename, type: file.mediaType, bytes }))
    } catch (error) {
      console.error(error)
      return { problem: `I could not open ${name}. Please send it again.` }
    }
  }
  if (audio === undefined) return { text: withFiles(text, kept) }
  try {
    const words = await wordsIn({ data: await audio.read(), mediaType: audio.mediaType })
    if (words === undefined) return { problem: CANNOT_LISTEN }
    return { text: withFiles([text, words].join('\n').trim(), kept) }
  } catch (error) {
    console.error(error)
    return { problem: 'I could not understand this voice message. Please send it again, or write.' }
  }
}

const CANNOT_LISTEN =
  'I cannot listen to voice messages yet. That needs an OpenAI or OpenRouter key, under Team rules, Change the model. Until then, please write to me.'

/** Whoever wrote the code of the screen is the owner, and this is where to write to them. */
async function keepOwner(
  handle: string,
  id: ChannelId,
  line: Line,
  { sender, channel }: MessageEvent,
): Promise<void> {
  const owner = { senderId: sender.id, channelId: channel.id }
  line.owner = owner
  await changeLink(handle, id, (link) => ({ ...link, owner }))
}

/** Send `text` in answer to the message `replyTo`. `false`: the service did not take it. */
async function reply(
  { adapter }: Line,
  { channelId, messageId }: Pick<Owed, 'channelId' | 'messageId'>,
  text: string,
): Promise<boolean> {
  const failure = await deliverText(adapter, channelId, text, 'dm', undefined, {
    replyTo: messageId,
  })
  if (failure !== undefined) console.error(`${adapter.platform} did not take an answer: ${failure}`)
  return failure === undefined
}

/** Send a file the bot made, or say where it is when the service does not take it. */
async function sendFile(handle: string, line: Line, owed: Owed, filename: string): Promise<void> {
  const { adapter } = line
  const data = await readKept(handle, filename)
  if (data !== undefined && adapter.capabilities.attachments.includes('file')) {
    const file = { kind: 'file' as const, filename, mediaType: mediaTypeOf(filename), data }
    const sent = await adapter.sendMessage({
      channel: { id: owed.channelId, type: 'dm' },
      text: filename,
      attachments: [file],
    })
    if (sent.ok) return
    console.error(
      `${adapter.platform} did not take a file: ${sent.error?.code ?? 'unknown reason'}`,
    )
  }
  await reply(line, owed, `${filename} is in our conversation in LoopBot. I cannot send it here.`)
}

/** Take a message of the owner to its last word, past their approvals and a restart, and answer it. */
async function answerOwed(handle: string, id: ChannelId, line: Line, owed: Owed): Promise<void> {
  const { signal } = line.closing
  try {
    const bot = await findBot(handle)
    if (bot === undefined) return
    const origin = { kind: 'owner' as const, name: nameOf(id), turn: owed.turn }
    const text = await askOnce(bot, origin, owed.text, signal).catch((error: unknown) => {
      signal.throwIfAborted()
      return error instanceof Error ? error.message : String(error)
    })
    while (line.state !== 'open') await sleep(1000, undefined, { signal })
    if (!(await reply(line, owed, text))) return
    for (const name of givenIn(readRows(bot.sessionId), owed.turn)) {
      await sendFile(handle, line, owed, name)
    }
    await changeLink(handle, id, (link) => ({
      ...link,
      owed: link.owed?.filter((one) => one.turn !== owed.turn),
    }))
  } catch (error) {
    // The app or the line closed. What is owed is kept, and goes on when the line opens again.
    if (!signal.aborted) console.error(`${nameOf(id)} of ${handle} left a message open.`, error)
  }
}

/** A message that arrives while the bot waits for the owner is their answer, or has to wait. */
async function decide(
  handle: string,
  id: ChannelId,
  line: Line,
  { text, ...where }: Pick<Owed, 'text' | 'channelId' | 'messageId'>,
): Promise<boolean> {
  const bot = await findBot(handle)
  if (bot === undefined) return false
  const pending = await pendingOf(bot)
  const [first] = pending
  if (first === undefined) return false

  const yes = readAnswer(text)
  const { asked } = (await linksOf(handle))[id] ?? {}
  const request = pending.find((one) => one.id === asked)
  if (yes === undefined || request === undefined) {
    // Kept before it is shown, so that a quick answer finds it.
    await changeLink(handle, id, (link) => ({ ...link, asked: first.id }))
    await reply(
      line,
      where,
      `I can start on that after this.\n\n${noticeOf(bot.profile.name, first)}`,
    )
    return true
  }
  await reply(line, where, yes ? 'On it.' : 'All right, I will not do that.')
  if (request.browser === true) {
    await approvalsOf(handle).answer(request.id, { send: yes })
    if (pending.length > 1) await askOwner(handle)
    return true
  }
  const turn = await answerApproval(bot, request.id, yes)
  // Whoever waits for the last word of the turn passes it on. After a restart, nobody waits for a routine's.
  if (isAwaited(turnOf(readRows(bot.sessionId)))) return true
  if (turn.status === 'done') await reply(line, where, turn.text)
  if (turn.status === 'error') await reply(line, where, turn.error)
  return true
}

/** What the owner wrote, from the moment it arrives. */
async function hear(handle: string, id: ChannelId, line: Line, event: MessageEvent): Promise<void> {
  const where = { channelId: event.channel.id, messageId: inboundMessageId(event) }
  const isNew = line.owner === undefined
  // The address of a chat can change, and what a routine finds goes to the last one.
  if (line.owner?.channelId !== event.channel.id) await keepOwner(handle, id, line, event)
  const known = isNew ? await greeting(handle) : await answerTo(handle, event)
  if (known !== undefined) return void (await reply(line, where, known))
  const read = await readMessage(handle, event)
  if ('problem' in read) return void (await reply(line, where, read.problem))
  const { text } = read
  if (await decide(handle, id, line, { text, ...where })) return

  const owed = { turn: randomUUID(), text, ...where }
  await changeLink(handle, id, (link) => ({ ...link, owed: [...(link.owed ?? []), owed] }))
  await answerOwed(handle, id, line, owed)
}

/** Open a line. For WhatsApp it goes on after this returns, until the owner scans the code. */
async function openLine(
  handle: string,
  id: ChannelId,
  { keys, owner, owed = [] }: Link,
): Promise<boolean> {
  const adapter = adapterFor(id, keys, folderOf(handle, id))
  const runner = new GatewayRunner({
    adapters: [adapter],
    connectFailure: 'isolate',
    reconnect: {},
    secrets: Object.values(keys),
    onAdapterState: (_platform, state) => {
      line.state = state === 'connected' ? 'open' : state === 'retrying' ? 'opening' : 'closed'
    },
    hooks: [{ name: 'owner', pre_inbound: ({ event }) => ({ block: !listensTo(line, event) }) }],
    handler: (event) => hear(handle, id, line, event),
  })
  const line: Line = {
    runner,
    adapter,
    code: newCode(),
    owner,
    state: 'opening',
    closing: new AbortController(),
  }
  lines().set(lineKey(handle, id), line)
  for (const one of owed) void answerOwed(handle, id, line, one)
  const started = runner.start()
  if (id === 'whatsapp') {
    started.catch((error: unknown) => {
      line.state = 'closed'
      console.error(`WhatsApp of ${handle} did not open.`, error)
    })
    return true
  }
  const { connected } = await started
  return connected.length > 0
}

async function closeLine(handle: string, id: ChannelId): Promise<void> {
  const line = lines().get(lineKey(handle, id))
  lines().delete(lineKey(handle, id))
  line?.closing.abort()
  await line?.runner.stop()
}

const linksOf = async (handle: string): Promise<Links> => (await file.read())[handle] ?? {}

const saveLink = (handle: string, id: ChannelId, link: Link | undefined) =>
  file.update((all) => ({ ...all, [handle]: { ...all[handle], [id]: link } }))

const changeLink = (handle: string, id: ChannelId, change: (link: Link) => Link) =>
  file.update((all) => {
    const link = all[handle]?.[id]
    return link === undefined ? all : { ...all, [handle]: { ...all[handle], [id]: change(link) } }
  })

/** Put a bot in a channel. `false`: the service refused the keys, and nothing was kept. */
export async function linkChannel(handle: string, id: ChannelId, keys: Keys): Promise<boolean> {
  const before = (await linksOf(handle))[id]
  // A service gives the messages of a token to one reader, so the old line closes first.
  await closeLine(handle, id)
  if (!(await openLine(handle, id, { keys, owner: before?.owner }))) {
    await closeLine(handle, id)
    if (before !== undefined) await openLine(handle, id, before)
    return false
  }
  await saveLink(handle, id, { keys, owner: before?.owner })
  return true
}

export async function unlinkChannel(handle: string, id: ChannelId): Promise<void> {
  await closeLine(handle, id)
  await saveLink(handle, id, undefined)
  await rm(folderOf(handle, id), { recursive: true, force: true })
}

/** The bot left the team. */
export async function dropChannels(handle: string): Promise<void> {
  for (const { id } of CHANNELS) await unlinkChannel(handle, id)
  await file.update(({ [handle]: _gone, ...rest }) => rest)
}

/** The state of each line of a bot, without its keys. */
export async function channelsOf(handle: string): Promise<ChannelView[]> {
  const links = await linksOf(handle)
  return await Promise.all(
    CHANNELS.flatMap(({ id }) => {
      const link = links[id]
      return link === undefined ? [] : [viewOf(id, link, lines().get(lineKey(handle, id)))]
    }),
  )
}

/** WhatsApp gives a code to scan, and can drop the line, or lose it for good, after it opened. */
function pairingOf(line: Line) {
  if (!(line.adapter instanceof WhatsAppAdapter)) return undefined
  const backend = line.adapter.getBackend()
  return backend instanceof WhatsAppBaileysBackend ? backend.pairing : undefined
}

async function viewOf(id: ChannelId, link: Link, line: Line | undefined): Promise<ChannelView> {
  if (line === undefined || line.state === 'closed') return { id, state: 'closed' }
  const pairing = pairingOf(line)
  if (pairing?.status === 'closed') return { id, state: 'closed' }
  if (pairing?.qr !== undefined) return { id, state: 'scan', qr: await toDataURL(pairing.qr) }
  if (line.state === 'opening' || pairing?.status === 'reconnecting')
    return { id, state: 'opening' }
  if (link.owner !== undefined) return { id, state: 'connected' }
  const invite = id === 'discord' ? inviteFor(link.keys.token ?? '') : undefined
  return { id, state: 'code', code: line.code, ...(invite !== undefined && { invite }) }
}

/** The first part of a Discord token is the id of its bot. */
function inviteFor(token: string): string | undefined {
  const clientId = Buffer.from(token.split('.')[0] ?? '', 'base64').toString()
  if (!/^\d+$/.test(clientId)) return undefined
  return `https://discord.com/oauth2/authorize?client_id=${clientId}&scope=bot&permissions=0`
}

/**
 * Write to the owner in every channel of a bot. `undefined` when it went out, or when there is
 * nowhere to send. Otherwise what kept it from going out anywhere.
 */
export async function tellOwner(handle: string, text: string): Promise<string | undefined> {
  const links = Object.entries(await linksOf(handle)) as [ChannelId, Link | undefined][]
  const sent = await Promise.all(
    links.flatMap(([id, link]) => {
      const owner = link?.owner
      if (owner === undefined) return []
      const line = lines().get(lineKey(handle, id))
      return [
        line?.state === 'open'
          ? deliverText(line.adapter, owner.channelId, text)
          : Promise.resolve(`${id}_closed`),
      ]
    }),
  )
  return sent.includes(undefined) ? undefined : sent[0]
}

/** Show the owner, in every channel of a bot, the request that waits first. */
export async function askOwner(handle: string): Promise<void> {
  const bot = await findBot(handle)
  const [first] = bot === undefined ? [] : await pendingOf(bot)
  if (bot === undefined || first === undefined) return
  for (const id of Object.keys(await linksOf(handle)) as ChannelId[]) {
    await changeLink(handle, id, (link) => ({ ...link, asked: first.id }))
  }
  const problem = await tellOwner(handle, noticeOf(bot.profile.name, first))
  if (problem !== undefined) console.error(`No chat app took the request: ${problem}`)
}

export async function startChannels(): Promise<() => Promise<void>> {
  for (const [handle, links] of Object.entries(await file.read())) {
    for (const [id, link] of Object.entries(links) as [ChannelId, Link | undefined][]) {
      if (link === undefined) continue
      // One bot with a bad token must not keep the others, or the app, from starting.
      const open = await openLine(handle, id, link).catch((error: unknown) => {
        console.error(error)
        return false
      })
      if (!open) console.error(`${nameOf(id)} did not open for ${handle}.`)
    }
  }
  return async () => {
    await Promise.all(
      [...lines().keys()].map((key) => {
        const [handle, id] = key.split('/') as [string, ChannelId]
        return closeLine(handle, id)
      }),
    )
  }
}
