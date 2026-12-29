import { rm } from 'node:fs/promises'
import { join } from 'node:path'

import { GatewayIntentBits } from 'discord.js'
import {
  type BasePlatformAdapter,
  createFilePairingStore,
  GatewayRunner,
  type MessageEvent,
  type PairingStore,
} from 'loopzero-gateway'
import { deliverText } from 'loopzero-gateway-agent'
import { DiscordAdapter } from 'loopzero-gateway-discord'
import { SlackAdapter } from 'loopzero-gateway-slack'
import { TelegramAdapter } from 'loopzero-gateway-telegram'
import { WhatsAppAdapter } from 'loopzero-gateway-whatsapp'
import { toDataURL } from 'qrcode'
import { z } from 'zod'

import { type ChannelId, CHANNELS, type ChannelView } from '../../shared/channels.js'
import { runBot, wordsOf } from './agent.js'
import { DATA_DIR, jsonFile } from './store.js'
import { findBot } from './team.js'

export const channelIdSchema = z.enum(CHANNELS.map((one) => one.id))

/** What the owner copied from the service, such as a bot token. */
export const channelKeysSchema = z.record(z.string(), z.string().trim().min(1).max(500))
type Keys = z.infer<typeof channelKeysSchema>

const linkSchema = z.object({
  keys: channelKeysSchema,
  /** The only person the bot listens to there, and the conversation they write in. */
  owner: z.object({ senderId: z.string(), channelId: z.string() }).optional(),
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
  pairing: PairingStore
  /** Where each person who has no code accepted yet wrote from. */
  seen: Map<string, string>
  owner: Link['owner']
  state: 'opening' | 'open' | 'closed'
  qr?: string
}
/** The open lines, by bot and channel. On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.channels')
const shared = globalThis as { [SLOT]?: Map<string, Line> }
const lines = () => (shared[SLOT] ??= new Map())

const lineKey = (handle: string, id: ChannelId) => `${handle}/${id}`
/** The accepted code and, for WhatsApp, the session: whoever holds it is that number. */
const folderOf = (handle: string, id: ChannelId) => join(DATA_DIR, 'channels', handle, id)

const nameOf = (id: ChannelId) => CHANNELS.find((one) => one.id === id)?.name ?? id

/** Long enough to find the phone and open the menu. WhatsApp gives a new code meanwhile. */
const SCAN_MS = 5 * 60_000

function adapterFor(
  id: ChannelId,
  keys: Keys,
  folder: string,
  onQr: (qr: string) => void,
): BasePlatformAdapter {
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
        onQr,
      })
  }
}

type Asked = Pick<Line, 'owner' | 'pairing' | 'seen'>

/** What the bot answers to one message, or `undefined` for a message it leaves alone. */
export async function answerTo(
  handle: string,
  id: ChannelId,
  { owner, pairing, seen }: Asked,
  event: MessageEvent,
): Promise<string | undefined> {
  // In a group, everyone would read what the bot tells its owner.
  if (event.channel.type !== 'dm') return undefined
  if (owner === undefined) {
    seen.set(event.sender.id, event.channel.id)
    const code = pairing.issue(id, event.sender.id)
    return `Your code is ${code}. Write it in LoopBot, under Connections, and I will answer you here.`
  }
  if (event.sender.id !== owner.senderId) return undefined
  const bot = await findBot(handle)
  if (bot === undefined) return undefined
  if (event.text.trim() === '') return 'I can only read text here.'
  if (event.text.trim() === '/start') return `${bot.profile.name} here. What do you need?`

  return wordsOf(await runBot(bot, undefined, event.text))
}

/** Open a line. For WhatsApp it goes on after this returns, until the owner scans the code. */
async function openLine(handle: string, id: ChannelId, { keys, owner }: Link): Promise<boolean> {
  const folder = folderOf(handle, id)
  const adapter = adapterFor(id, keys, folder, (qr) => (line.qr = qr))
  const runner = new GatewayRunner({
    adapters: [adapter],
    connectFailure: 'isolate',
    reconnect: {},
    secrets: Object.values(keys),
    onAdapterState: (_platform, state) => {
      line.state = state === 'connected' ? 'open' : state === 'retrying' ? 'opening' : 'closed'
      delete line.qr
    },
    handler: async (event) => {
      const text = await answerTo(handle, id, line, event)
      if (text !== undefined) await deliverText(adapter, event.channel.id, text)
    },
  })
  const line: Line = {
    runner,
    adapter,
    pairing: createFilePairingStore({ dir: folder }),
    seen: new Map(),
    owner,
    state: 'opening',
  }
  lines().set(lineKey(handle, id), line)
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
  await line?.runner.stop()
}

const linksOf = async (handle: string): Promise<Links> => (await file.read())[handle] ?? {}

const saveLink = (handle: string, id: ChannelId, link: Link | undefined) =>
  file.update((all) => ({ ...all, [handle]: { ...all[handle], [id]: link } }))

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

/** The owner brought back the code the bot gave them. `false`: no one is waiting with this code. */
export async function acceptCode(handle: string, id: ChannelId, code: string): Promise<boolean> {
  const line = lines().get(lineKey(handle, id))
  const link = (await linksOf(handle))[id]
  if (line === undefined || link === undefined) return false
  const accepted = await line.pairing.approve(code)
  if (!accepted.ok) return false
  const channelId = line.seen.get(accepted.senderId)
  if (channelId === undefined) return false
  const owner = { senderId: accepted.senderId, channelId }
  await saveLink(handle, id, { ...link, owner })
  line.owner = owner
  line.seen.clear()
  const name = (await findBot(handle))?.profile.name ?? 'Your bot'
  await deliverText(line.adapter, channelId, `${name} here. What do you need?`)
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

async function viewOf(id: ChannelId, link: Link, line: Line | undefined): Promise<ChannelView> {
  if (line === undefined || line.state === 'closed') return { id, state: 'closed' }
  if (line.state === 'opening') {
    return line.qr === undefined
      ? { id, state: 'opening' }
      : { id, state: 'scan', qr: await toDataURL(line.qr) }
  }
  if (link.owner !== undefined) return { id, state: 'connected' }
  const invite = id === 'discord' ? inviteFor(link.keys.token ?? '') : undefined
  return { id, state: 'code', ...(invite !== undefined && { invite }) }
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
