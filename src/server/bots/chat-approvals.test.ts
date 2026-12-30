import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'chat-approvals-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

interface Said {
  text: string
  reply_parameters?: { message_id: number }
}
/** What the bot wrote in the chat, and what the owner wrote that it did not read yet. */
let said: Said[]
let waiting: unknown[]
let updates = 0
/** What the tool answered, as the model was told. */
let outcomes: string[]

const OWNER = 42
/** The owner writes. Returns the id of the message. */
const writes = (text: string) => {
  updates += 1
  waiting.push({
    update_id: updates,
    message: {
      message_id: updates,
      date: 1,
      text,
      from: { id: OWNER, is_bot: false, first_name: 'Ana' },
      chat: { id: OWNER, type: 'private', first_name: 'Ana' },
    },
  })
  return updates
}

/** Telegram and the model, in one server. The model publishes a post, and says how that went. */
const services = createServer((request, response) => {
  let body = ''
  request.on('data', (part: Buffer) => (body += part.toString()))
  request.on('end', () => {
    if (request.url?.startsWith('/v1/') === true) {
      const { messages } = JSON.parse(body) as { messages: { role: string; content: unknown }[] }
      const last = messages.at(-1)
      const isResult = last?.role === 'tool'
      if (isResult) outcomes.push(JSON.stringify(last.content))
      const post = JSON.stringify({ title: 'Summer sale', body: 'Everything at half price.' })
      const call = {
        index: 0,
        id: `call-${String(messages.length)}`,
        type: 'function',
        function: { name: 'publish_post', arguments: post },
      }
      const choice = isResult
        ? {
            index: 0,
            delta: { role: 'assistant', content: 'That is settled.' },
            finish_reason: 'stop',
          }
        : {
            index: 0,
            delta: { role: 'assistant', tool_calls: [call] },
            finish_reason: 'tool_calls',
          }
      const chunk = { id: 's', object: 'chat.completion.chunk', created: 0, model: 'm' }
      response.writeHead(200, { 'content-type': 'text/event-stream' })
      response.end(`data: ${JSON.stringify({ ...chunk, choices: [choice] })}\n\ndata: [DONE]\n\n`)
      return
    }
    const method = request.url?.split('/').at(-1) ?? ''
    response.setHeader('content-type', 'application/json')
    const answer = (result: unknown) => response.end(JSON.stringify({ ok: true, result }))
    if (method === 'getMe') answer({ id: 1, is_bot: true, first_name: 'Quill', username: 'q_bot' })
    else if (method === 'getUpdates') {
      const now = waiting
      waiting = []
      setTimeout(() => answer(now), now.length > 0 ? 0 : 50)
    } else if (method === 'sendMessage') {
      said.push(JSON.parse(body) as Said)
      answer({ message_id: 9000, date: 1, chat: { id: OWNER, type: 'private' }, text: '' })
    } else answer(true)
  })
})
beforeAll(() => new Promise<void>((done) => services.listen(0, '127.0.0.1', done)))
afterAll(() => {
  services.closeAllConnections()
  services.close()
})

let app: ChildProcess | undefined
let home: string
beforeEach(() => {
  said = []
  waiting = []
  outcomes = []
  home = mkdtempSync(join(root, 'home-'))
})
afterEach(() => void app?.kill('SIGKILL'))

const from = (name: string) => JSON.stringify(join(import.meta.dirname, name))

/** Runs `script` in a process of its own, with the modules of the app at hand, and keeps it open. */
function start(script: string): Promise<void> {
  const source = `
    const channels = await import(${from('channels.ts')})
    const team = await import(${from('team.ts')})
    const agent = await import(${from('agent.ts')})
    const { requestsOf } = await import(${from('approvals.ts')})
    setInterval(() => {}, 1000)
    ${script}
    console.log('READY')`
  const { port } = services.address() as AddressInfo
  const child = spawn(
    process.execPath,
    ['--import', 'tsx', '--input-type=module', '--eval', source],
    {
      env: {
        PATH: process.env.PATH,
        HOME: home,
        BOTS_DATA_DIR: join(home, 'bots'),
        LLM_MODEL: 'openai/gpt-5.2-mini',
        OPENAI_API_KEY: `sk-${'x'.repeat(20)}`,
        OPENAI_API_BASE_URL: `http://127.0.0.1:${String(port)}/v1`,
        TELEGRAM_API_BASE: `http://127.0.0.1:${String(port)}`,
      },
    },
  )
  app = child
  return new Promise((ready, failed) => {
    let output = ''
    const read = (part: Buffer) => {
      output += part.toString()
      if (/^READY$/m.test(output)) ready()
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('exit', () => failed(new Error(output)))
  })
}

const profile = JSON.stringify({ ...STARTERS[0]!.profile, name: 'Quill', enabled: true, model: '' })
/** Quill in Telegram, with its owner known. */
const CONNECTED = `
  await team.addBot(${profile})
  await channels.linkChannel('quill', 'telegram', { token: '1:s3cret' })
  const [{ code }] = await channels.channelsOf('quill')
  console.log('CODE ' + code)`

/** Starts the app, has the owner send the code, and asks for the post. */
async function askForThePost(script = ''): Promise<number> {
  const ready = start(`${CONNECTED}\n${script}`)
  let output = ''
  app?.stdout?.on('data', (part: Buffer) => (output += part.toString()))
  await ready
  const code = /CODE (\S+)/.exec(output)?.[1]
  writes(code!)
  await vi.waitFor(() => expect(said).toHaveLength(1), 10_000)
  const question = writes('Publish the sale.')
  await vi.waitFor(() => expect(said).toHaveLength(2), 20_000)
  return question
}
const last = () => said.at(-1)!

it('says in the chat what it needs a yes for, and goes on once with it', async () => {
  const question = await askForThePost()
  expect(last().text).toMatch(/Publish this post\?[^]*Summer sale[^]*half price[^]*yes or no/)

  writes('yes')
  await vi.waitFor(() => expect(last().text).toBe('That is settled.'), 20_000)
  expect(last().reply_parameters).toEqual({ message_id: question })
  expect(outcomes.filter((one) => one.includes('posts/'))).toHaveLength(1)
}, 60_000)

it('does not do what the owner says no to', async () => {
  await askForThePost()
  writes('No.')
  await vi.waitFor(() => expect(last().text).toBe('That is settled.'), 20_000)
  expect(outcomes).toHaveLength(1)
  expect(outcomes[0]).not.toContain('posts/')
}, 60_000)

it('takes no other message for a yes', async () => {
  await askForThePost()
  writes('yes, but change the title first')
  await vi.waitFor(() => expect(said).toHaveLength(3), 10_000)
  expect(last().text).toContain('Publish this post?')
  expect(outcomes).toEqual([])
}, 60_000)

it('takes the yes, and answers in the chat, after a restart', async () => {
  const question = await askForThePost()
  app?.kill('SIGKILL')
  await start('await channels.startChannels()')

  writes('sim')
  await vi.waitFor(() => expect(last().text).toBe('That is settled.'), 20_000)
  expect(last().reply_parameters).toEqual({ message_id: question })
  expect(outcomes.filter((one) => one.includes('posts/'))).toHaveLength(1)
}, 90_000)

it('answers in the chat when the owner said yes somewhere else', async () => {
  const question = await askForThePost(`
    void (async () => {
      const bot = await team.findBot('quill')
      for (;;) {
        const [request] = await requestsOf(bot.sessionId)
        if (request !== undefined) return await agent.answerApproval(bot, request.approvalId, true)
        await new Promise((later) => setTimeout(later, 100))
      }
    })()`)
  await vi.waitFor(() => expect(last().text).toBe('That is settled.'), 20_000)
  expect(last().reply_parameters).toEqual({ message_id: question })
}, 60_000)

it('ends a routine after the yes it waits for, and sends its result once', async () => {
  await askForThePost(`
    const routines = await import(${from('routines.ts')})
    setInterval(async () => {
      const [view] = await routines.routinesOf('quill')
      if (view?.runs[0] !== undefined) console.log('RUN ' + view.runs[0].state)
    }, 100)
    process.on('SIGUSR2', async () => {
      await routines.addHook('quill', 'Publish the weekly sale.')
      const [view] = await routines.routinesOf('quill')
      await routines.callHook(view.id, '')
    })`)
  const states: string[] = []
  app?.stdout?.on('data', (part: Buffer) => {
    for (const [, state] of part.toString().matchAll(/^RUN (\w+)$/gm)) {
      if (states.at(-1) !== state) states.push(state!)
    }
  })
  // The routine starts while an older request still waits, and stands in line for it.
  app?.kill('SIGUSR2')
  await vi.waitFor(() => expect(states).toEqual(['running']), 10_000)
  writes('yes')
  const questions = () => said.filter((one) => one.text.includes('Publish this post?'))
  await vi.waitFor(() => expect(questions()).toHaveLength(2), 20_000)
  const before = said.length
  expect(states).toEqual(['running'])

  writes('yes')
  await vi.waitFor(() => expect(states).toEqual(['running', 'done']), 20_000)
  await new Promise((later) => setTimeout(later, 1500))
  expect(said.slice(before).filter((one) => one.text === 'That is settled.')).toHaveLength(1)
}, 90_000)
