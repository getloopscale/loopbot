import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import type { ChatEntry, TaskView } from '../../shared/bots.js'
import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'tasks-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** What each request to the model was about, in order. */
let asked: string[]
/** The model never answers a request about this. */
let stuckOn: string | undefined

/** Speaks to the bots as a model does: Scout does the task, the judge accepts it, Quill reports it. */
const model = createServer((request, response) => {
  let body = ''
  request.on('data', (part: Buffer) => (body += part.toString()))
  request.on('end', () => {
    const { messages } = JSON.parse(body) as { messages: { role: string; content: unknown }[] }
    const last = JSON.stringify(messages.findLast((one) => one.role === 'user')?.content)
    const about = last.includes('kind=\\"task\\"')
      ? 'task'
      : last.includes('kind=\\"report\\"')
        ? 'report'
        : 'judge'
    asked.push(about)
    if (about === stuckOn) return
    const content = { task: 'Rio is at 24.', judge: 'DONE: it has it', report: 'It is 24 in Rio.' }
    const choice = {
      index: 0,
      delta: { role: 'assistant', content: content[about] },
      finish_reason: 'stop',
    }
    const chunk = { id: 's', object: 'chat.completion.chunk', created: 0, model: 'm' }
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.end(`data: ${JSON.stringify({ ...chunk, choices: [choice] })}\n\ndata: [DONE]\n\n`)
  })
})
beforeAll(() => new Promise<void>((done) => model.listen(0, '127.0.0.1', done)))
afterAll(() => void model.close())

let app: ChildProcess | undefined
let home: string
beforeEach(() => {
  asked = []
  stuckOn = undefined
  home = mkdtempSync(join(root, 'home-'))
})
afterEach(() => void app?.kill('SIGKILL'))

/** Runs `script` in a process of its own, with the modules of the app at hand, and keeps it open. */
function start(script: string): Promise<string> {
  const source = `
    const tasks = await import(${JSON.stringify(join(import.meta.dirname, 'tasks.ts'))})
    const team = await import(${JSON.stringify(join(import.meta.dirname, 'team.ts'))})
    const { readRows, toEntries } = await import(${JSON.stringify(join(import.meta.dirname, 'conversation.ts'))})
    const say = (value) => console.log('SAID' + JSON.stringify(value))
    setInterval(() => {}, 1000)
    ${script}`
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
        OPENAI_API_BASE_URL: `http://127.0.0.1:${String((model.address() as AddressInfo).port)}/v1`,
      },
    },
  )
  app = child
  return new Promise((said, failed) => {
    let output = ''
    const read = (part: Buffer) => {
      output += part.toString()
      const line = /^SAID(.*)$/m.exec(output)
      if (line?.[1] !== undefined) said(line[1])
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('exit', () => failed(new Error(output)))
  })
}

const profileOf = (name: string) =>
  JSON.stringify({ ...STARTERS[0]!.profile, name, enabled: true, model: '' })

const HAND_OVER = `
  await team.addBot(${profileOf('Quill')})
  await team.addBot(${profileOf('Scout')})
  const quill = await team.findBot('quill')
  const task = { name: 'Scout', title: 'Weather in Rio', details: 'How warm is it?' }
  const answers = [await tasks.handOver(quill, task), await tasks.handOver(quill, task)]
  say(answers)`

const WHEN_DONE = `
  for (;;) {
    const [task] = await tasks.tasksView()
    if (task.state !== 'working') {
      const of = async (handle) => toEntries(readRows((await team.findBot(handle)).sessionId))
      say({ board: await tasks.tasksView(), quill: await of('quill'), scout: await of('scout') })
      break
    }
    await new Promise((later) => setTimeout(later, 50))
  }`

interface Ended {
  board: TaskView[]
  quill: ChatEntry[]
  scout: ChatEntry[]
}

const FINISHED = {
  board: [
    {
      title: 'Weather in Rio',
      from: 'quill',
      to: 'scout',
      state: 'done',
      outcome: 'Rio is at 24.',
    },
  ],
  scout: [
    { from: 'teammate', name: 'Quill', text: 'Weather in Rio' },
    { from: 'bot', text: 'Rio is at 24.' },
  ],
  quill: [
    { from: 'teammate', name: 'Scout', text: 'Finished: Weather in Rio' },
    { from: 'bot', text: 'It is 24 in Rio.' },
  ],
}

it('gives a task to a teammate once, and tells the bot that asked once', async () => {
  const said = JSON.parse(await start(HAND_OVER + WHEN_DONE)) as string[]
  expect(said).toEqual([
    'Scout has it. You will be told here when it ends.',
    'Scout already has this task.',
  ])
  await vi.waitFor(() => expect(asked).toEqual(['task', 'judge', 'report']), 10_000)
}, 30_000)

it.each(['task', 'judge', 'report'])(
  'delivers a task once when the app is killed at the %s',
  async (moment) => {
    stuckOn = moment
    await start(HAND_OVER)
    await vi.waitFor(() => expect(asked.at(-1)).toBe(moment), 15_000)
    app?.kill('SIGKILL')
    stuckOn = undefined

    const ended = JSON.parse(await start(`await tasks.resumeTasks(); ${WHEN_DONE}`)) as Ended

    expect(ended).toMatchObject(FINISHED)
    // Only what was cut short is asked again.
    const once = ['task', 'judge', 'report']
    const again = { task: ['task'], judge: ['judge'], report: ['report'] }[moment] ?? []
    expect([...asked].sort()).toEqual([...once, ...again].sort())
  },
  45_000,
)
