import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { MessageEvent } from 'loopzero-gateway'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'connections-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

// Loading the packages behind these modules takes seconds, which no single test should pay for.
await import('./channels.js')

// The folder is read when the module loads, so every test loads the modules again with its own.
let apps: typeof import('./apps.js')
let team: typeof import('./team.js')
let channels: typeof import('./channels.js')

/** An app that speaks MCP and lists `offered`, to whoever sends the token. */
let tracker: Server
let offered: string[]
let url: string

beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(root, 'data-')))
  apps = await import('./apps.js')
  team = await import('./team.js')
  channels = await import('./channels.js')
  await team.addBot({ ...STARTERS[0]!.profile, enabled: true })

  offered = ['create_issue', 'search']
  tracker = createServer((request, response) => {
    let body = ''
    request.on('data', (part: Buffer) => (body += part.toString()))
    request.on('end', () => {
      if (request.method !== 'POST') {
        response.writeHead(405).end()
        return
      }
      if (request.headers.authorization !== 'Bearer s3cret') {
        response.writeHead(403).end()
        return
      }
      const { id, method } = JSON.parse(body) as { id?: number; method: string }
      if (id === undefined) {
        response.writeHead(202).end()
        return
      }
      const results: Record<string, unknown> = {
        initialize: {
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'tracker', version: '1.0.0' },
        },
        'tools/list': {
          tools: offered.map((name) => ({
            name,
            description: '',
            annotations: { readOnlyHint: name === 'search' },
            inputSchema: { type: 'object' },
          })),
        },
      }
      const result = results[method]
      const outcome = result ? { result } : { error: { code: -32601, message: 'Not found' } }
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({ jsonrpc: '2.0', id, ...outcome }))
    })
  })
  await new Promise<void>((done) => tracker.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${(tracker.address() as AddressInfo).port}/mcp`
  // Loading the modules again takes seconds on a busy machine.
}, 60_000)
afterEach(() => tracker.close())

const quill = async () => (await team.findBot('quill'))!
const connect = () =>
  apps.connectApp('quill', { name: 'My Tracker', url, token: 's3cret' }, 'http://localhost')

describe('the apps of a bot', () => {
  it('asks before every tool until the owner says otherwise', async () => {
    await connect()
    const before = await apps.appAccessOf(await quill())
    expect(Object.keys(before.approvals)).toEqual([
      'mcp_my-tracker_create_issue',
      'mcp_my-tracker_search',
    ])

    await apps.setAppAsks('quill', 'my-tracker', { asks: false })
    expect((await apps.appAccessOf(await quill())).approvals).toEqual({})
  })

  it('lets a bot read without asking once the owner says so, and still asks for the rest', async () => {
    await connect()
    await apps.setAppAsks('quill', 'my-tracker', { readsFreely: true })
    expect(Object.keys((await apps.appAccessOf(await quill())).approvals)).toEqual([
      'mcp_my-tracker_create_issue',
    ])
  })

  it('offers a tool the app added later only after the owner looks again', async () => {
    await connect()
    offered.push('delete_project')
    const included = async () =>
      (await apps.appAccessOf(await quill())).servers['my-tracker']?.tools?.include
    expect(await included()).toEqual(['create_issue', 'search'])

    await apps.refreshApp('quill', 'my-tracker')
    expect(await included()).toEqual(['create_issue', 'search', 'delete_project'])
  })

  it('never offers a tool whose approval could not be asked for', async () => {
    offered = ['search', 'x'.repeat(64)]
    await connect()
    expect((await apps.appsOf('quill'))[0]?.tools).toEqual(['search'])
  })

  it('keeps the token away from the screen and the app away from the other bots', async () => {
    await connect()
    expect(JSON.stringify(await apps.appsOf('quill'))).not.toContain('s3cret')
    expect(await apps.appsOf('scout')).toEqual([])
  })

  it('keeps nothing of an app that does not answer', async () => {
    const refused = apps.connectApp(
      'quill',
      { name: 'Tracker', url, token: 'wrong' },
      'http://localhost',
    )
    await expect(refused).rejects.toThrow(/Tracker did not answer/)
    expect(await apps.appsOf('quill')).toEqual([])
  })
})

describe('a message in a chat app', () => {
  const message = (text: string, sender: string, type: 'dm' | 'group' = 'dm') =>
    ({
      platform: 'slack',
      text,
      sender: { id: sender },
      channel: { id: 'D9', type },
    }) as MessageEvent
  const line = (senderId?: string) => ({
    code: 'K7QM-2XPA',
    owner: senderId === undefined ? undefined : { senderId, channelId: 'D9' },
  })

  it('is heard from the owner, and answered', async () => {
    const event = message('/start', 'U42')
    expect(channels.listensTo(line('U42'), event)).toBe(true)
    expect(await channels.answerTo('quill', event)).toMatch(/^Quill here/)
  })

  it.each([
    ['a stranger', line('U42'), message('hi', 'U7')],
    ['a group the owner is in', line('U42'), message('hi', 'U42', 'group')],
    ['anyone without the code, while there is no owner', line(), message('hi', 'U7')],
    ['a group, even with the code', line(), message('K7QM-2XPA', 'U7', 'group')],
  ])('is not heard from %s', (_who, open, event) => {
    expect(channels.listensTo(open, event)).toBe(false)
  })

  it.each(['K7QM-2XPA', ' k7qm 2xpa '])('is heard with the code on screen, as %j', (text) => {
    expect(channels.listensTo(line(), message(text, 'U7'))).toBe(true)
  })
})

describe('a chat app', () => {
  /** Telegram's Bot API, with one message from the owner waiting. */
  let api: Server
  let said: { chat_id: number; text: string; reply_parameters?: { message_id: number } }[]
  let refuses = false
  let waiting: unknown[]
  let updates = 0
  const writes = (id: number, text: string, chatId = id) => {
    updates += 1
    const from = { id, is_bot: false, first_name: 'Ana' }
    const chat = { id: chatId, type: 'private', first_name: 'Ana' }
    waiting.push({
      update_id: updates,
      message: { message_id: updates, date: 1, text, from, chat },
    })
  }

  beforeEach(async () => {
    said = []
    refuses = false
    waiting = []
    writes(7, 'hi')
    api = createServer((request, response) => {
      let body = ''
      request.on('data', (part: Buffer) => (body += part.toString()))
      request.on('end', () => {
        const method = request.url?.split('/').at(-1) ?? ''
        response.setHeader('content-type', 'application/json')
        const answer = (result: unknown) => response.end(JSON.stringify({ ok: true, result }))
        if (refuses) {
          response.writeHead(401)
          response.end(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' }))
        } else if (method === 'getMe') {
          answer({ id: 1, is_bot: true, first_name: 'Quill', username: 'quill_bot' })
        } else if (method === 'getUpdates') {
          const now = waiting
          waiting = []
          setTimeout(() => answer(now), now.length > 0 ? 0 : 50)
        } else if (method === 'sendMessage') {
          said.push(JSON.parse(body) as (typeof said)[number])
          answer({ message_id: 2, date: 1, chat: { id: 42, type: 'private' }, text: '' })
        } else answer(true)
      })
    })
    await new Promise<void>((done) => api.listen(0, '127.0.0.1', done))
    vi.stubEnv('TELEGRAM_API_BASE', `http://127.0.0.1:${(api.address() as AddressInfo).port}`)
  })
  afterEach(async () => {
    await channels.dropChannels('quill')
    api.closeAllConnections()
    api.close()
  })

  it('knows its owner by the code on screen, and says nothing to anyone else', async () => {
    expect(await channels.linkChannel('quill', 'telegram', { token: '1:s3cret' })).toBe(true)
    const [view] = await channels.channelsOf('quill')
    expect(view).toMatchObject({ id: 'telegram', state: 'code' })
    expect(await channels.tellOwner('quill', 'early')).toBeUndefined()

    writes(42, view!.code!)
    await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 15_000 })
    expect(said[0]).toMatchObject({ chat_id: 42, text: 'Quill here. What do you need?' })
    expect(await channels.channelsOf('quill')).toEqual([{ id: 'telegram', state: 'connected' }])

    await channels.tellOwner('quill', 'The report is ready.')
    expect(said.map((one) => [one.chat_id, one.text])).toEqual([
      [42, 'Quill here. What do you need?'],
      [42, 'The report is ready.'],
    ])
  }, 60_000)

  it('writes to the owner where they wrote last', async () => {
    await channels.linkChannel('quill', 'telegram', { token: '1:s3cret' })
    const [view] = await channels.channelsOf('quill')
    writes(42, view!.code!)
    await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 15_000 })

    writes(42, '/start', 43)
    await vi.waitFor(() => expect(said).toHaveLength(2), { timeout: 15_000 })
    await channels.tellOwner('quill', 'The report is ready.')
    expect(said.map((one) => one.chat_id)).toEqual([42, 43, 43])
  }, 60_000)

  it('quotes the message it answers, and nothing when it writes first', async () => {
    await channels.linkChannel('quill', 'telegram', { token: '1:s3cret' })
    const [view] = await channels.channelsOf('quill')
    writes(42, view!.code!)
    const code = updates
    await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 15_000 })
    writes(42, '/start')
    await vi.waitFor(() => expect(said).toHaveLength(2), { timeout: 15_000 })
    await channels.tellOwner('quill', 'The report is ready.')

    expect(said.map((one) => one.reply_parameters?.message_id)).toEqual([code, code + 1, undefined])
  }, 60_000)

  it('sends what waits in the browser once the owner says yes in the chat', async () => {
    const { approvalsOf } = await import('./browser-approvals.js')
    await channels.linkChannel('quill', 'telegram', { token: '1:s3cret' })
    const [view] = await channels.channelsOf('quill')
    writes(42, view!.code!)
    await vi.waitFor(() => expect(said).toHaveLength(1), { timeout: 15_000 })

    let sent = 0
    const approvals = approvalsOf('quill')
    const gate = await approvals.gateOptions()
    approvals.beforeTool({})
    gate.onRequest({
      url: 'https://shop.example/orders',
      method: 'POST',
      headers: {},
      body: 'item=lamp',
      hasBody: true,
      resourceType: 'Document',
      targetId: 'tab',
      pageUrl: 'https://shop.example/',
      send: () => {
        sent += 1
        return Promise.resolve({ sent: true, status: 201 })
      },
      drop: () => Promise.resolve(),
    })
    await vi.waitFor(() => expect(said).toHaveLength(2), { timeout: 15_000 })
    expect(said[1]?.text).toMatch(/Send this to shop\.example\?[^]*item=lamp/)
    expect(sent).toBe(0)

    writes(42, 'yes')
    await vi.waitFor(() => expect(sent).toBe(1), { timeout: 15_000 })
    expect(approvals.requests()).toEqual([])
  }, 60_000)

  it('keeps nothing of a token the service refuses', async () => {
    refuses = true
    expect(await channels.linkChannel('quill', 'telegram', { token: '1:wrong' })).toBe(false)
    expect(await channels.channelsOf('quill')).toEqual([])
  }, 60_000)
})
