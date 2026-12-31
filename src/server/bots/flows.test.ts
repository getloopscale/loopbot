import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'

import type { FlowRun } from '../../shared/flows.js'
import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'flows-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))

/** The step each request to the model was for, in order. */
let asked: string[]
/** The model never answers a request for this step. */
let stuckOn: string | undefined
let answerOf: (step: string) => string

/** Speaks as a model does. A step of a bot says its name, and a decision is a call of its tool. */
const model = createServer((request, response) => {
  let body = ''
  request.on('data', (part: Buffer) => (body += part.toString()))
  request.on('end', () => {
    const { messages } = JSON.parse(body) as { messages: { role: string; content: unknown }[] }
    const last = JSON.stringify(messages.findLast((one) => one.role === 'user')?.content)
    const decides = last.includes('<evidence>')
    const step = decides ? 'decide' : (/STEP-(\w+)/.exec(last)?.[1] ?? 'other')
    // The model already used its tool, and only closes its turn.
    const closes = messages.at(-1)?.role === 'tool'
    if (!closes) asked.push(step)
    if (step === stuckOn) return
    const args = JSON.stringify({ value: answerOf(step) === 'yes', reason: 'It says so.' })
    const call = {
      index: 0,
      id: 'c',
      type: 'function',
      function: { name: 'answer', arguments: args },
    }
    const delta =
      decides && !closes
        ? { role: 'assistant', content: null, tool_calls: [call] }
        : { role: 'assistant', content: answerOf(step) }
    const choices = [{ index: 0, delta, finish_reason: decides && !closes ? 'tool_calls' : 'stop' }]
    const chunk = { id: 's', object: 'chat.completion.chunk', created: 0, model: 'm', choices }
    response.writeHead(200, { 'content-type': 'text/event-stream' })
    response.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`)
  })
})
beforeAll(() => new Promise<void>((done) => model.listen(0, '127.0.0.1', done)))
afterAll(() => void model.close())

let app: ChildProcess | undefined
let home: string
beforeEach(() => {
  asked = []
  stuckOn = undefined
  answerOf = (step) => (step === 'decide' ? 'yes' : `${step} is ready.`)
  home = mkdtempSync(join(root, 'home-'))
})
afterEach(() => void app?.kill('SIGKILL'))

/** Runs `script` in a process of its own, with the modules of the app at hand, and keeps it open. */
function start<T>(script: string): Promise<T> {
  const source = `
    const flows = await import(${JSON.stringify(join(import.meta.dirname, 'flows.ts'))})
    const team = await import(${JSON.stringify(join(import.meta.dirname, 'team.ts'))})
    const say = (value) => console.log('SAID' + JSON.stringify(value))
    const later = (ms) => new Promise((done) => setTimeout(done, ms))
    /** The last run of the only flow, once it is in one of these states. */
    const until = async (...states) => {
      for (;;) {
        const [{ id }] = await flows.flowsView()
        const [run] = (await flows.flowView(id)).runs
        if (states.includes(run?.state)) return run
        await later(30)
      }
    }
    setInterval(() => {}, 1000)
    ${script}`
  const args = ['--import', 'tsx', '--input-type=module', '--eval', source]
  const child = spawn(process.execPath, args, {
    env: {
      PATH: process.env.PATH,
      HOME: home,
      BOTS_DATA_DIR: join(home, 'bots'),
      LLM_MODEL: 'openai/gpt-5.2-mini',
      OPENAI_API_KEY: `sk-${'x'.repeat(20)}`,
      OPENAI_API_BASE_URL: `http://127.0.0.1:${String((model.address() as AddressInfo).port)}/v1`,
    },
  })
  app = child
  return new Promise((said, failed) => {
    let output = ''
    const read = (part: Buffer) => {
      output += part.toString()
      const line = /^SAID(.*)$/m.exec(output)
      if (line?.[1] !== undefined) said(JSON.parse(line[1]) as T)
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('exit', () => failed(new Error(output)))
  })
}

const scout = JSON.stringify({ ...STARTERS[0]!.profile, name: 'Scout', enabled: true, model: '' })
const ask = (id: string) => ({ id, kind: 'ask', bot: 'scout', prompt: `STEP-${id}` })
/** A script that makes the flow and starts it. */
const run = (...steps: object[]) => `
  await team.addBot(${scout})
  const flow = await flows.addFlow(${JSON.stringify({ name: 'Watch', trigger: { kind: 'hand' }, steps })})
  const id = await flows.startFlow(flow)`
const DECIDE = {
  id: 'if',
  kind: 'decide',
  question: 'Is it?',
  yes: [ask('good')],
  no: [ask('bad')],
}
const OK = { id: 'ok', kind: 'approve', note: 'Look at it.' }

it('gives each step what the one before gave, and takes the way that was decided', async () => {
  const ended = await start<FlowRun>(`${run(ask('first'), DECIDE, ask('end'))}
    say(await until('done', 'failed'))`)
  expect(asked).toEqual(['first', 'decide', 'good', 'end'])
  expect(ended).toMatchObject({
    state: 'done',
    marks: { if: { yes: true }, good: { text: 'good is ready.' }, end: { text: 'end is ready.' } },
  })
  expect(ended.marks.bad).toBeUndefined()
}, 30_000)

it('after a restart, asks again only for what had no answer', async () => {
  stuckOn = 'good'
  await start(`${run(ask('first'), DECIDE, ask('end'))}
    say('on')`)
  await vi.waitFor(() => expect(asked).toEqual(['first', 'decide', 'good']), 20_000)
  app?.kill('SIGKILL')

  stuckOn = undefined
  const ended = await start<FlowRun>(
    `await flows.resumeFlows(); say(await until('done', 'failed'))`,
  )
  expect(ended.state).toBe('done')
  expect(asked).toEqual(['first', 'decide', 'good', 'good', 'end'])
}, 60_000)

it('waits for the owner across a restart, and goes on with a yes', async () => {
  const waiting = await start<FlowRun>(`${run(ask('first'), OK, ask('end'))}
    say(await until('waiting'))`)
  expect(waiting.marks.ok).toMatchObject({ state: 'waiting', text: 'first is ready.' })
  app?.kill('SIGKILL')

  const ended = await start<FlowRun>(`await flows.resumeFlows()
    const { id } = await until('waiting')
    await later(1500)
    await flows.answerStep(id, 'ok', true)
    say(await until('done', 'failed', 'stopped'))`)
  expect(ended.state).toBe('done')
  expect(asked).toEqual(['first', 'end'])
}, 60_000)

it('does nothing after a no', async () => {
  const ended = await start<FlowRun>(`${run(ask('first'), OK, ask('end'))}
    await until('waiting')
    await flows.answerStep(id, 'ok', false)
    say(await until('done', 'failed', 'stopped'))`)
  expect(ended.state).toBe('stopped')
  expect(asked).toEqual(['first'])
}, 30_000)

it('goes on with a failed run from the step that failed', async () => {
  const [failed, ended] = await start<FlowRun[]>(`
    await team.addBot(${scout})
    const steps = ${JSON.stringify([ask('first'), { ...ask('end'), bot: 'scout' }])}
    const flow = await flows.addFlow({ name: 'Watch', trigger: { kind: 'hand' }, steps })
    const scoutBot = await team.findBot('scout')
    const turn = (enabled) => team.saveProfile('scout', { ...scoutBot.profile, enabled })
    const id = await flows.startFlow(flow)
    while ((await flows.flowView(flow)).runs[0].marks.first?.state !== 'done') await later(5)
    await turn(false)
    const failed = await until('failed', 'done')
    await turn(true)
    if (failed.state === 'failed') await flows.retryRun(id)
    say([failed, await until('done')])`)
  expect([failed?.state, ended?.state]).toEqual(['failed', 'done'])
  expect(asked.filter((one) => one === 'first')).toHaveLength(1)
}, 30_000)

it('does not start with a step that is not finished', async () => {
  const said = await start<string>(`
    await team.addBot(${scout})
    const steps = [{ id: 'a', kind: 'ask', bot: 'scout', prompt: '' }]
    const flow = await flows.addFlow({ name: 'Watch', trigger: { kind: 'hand' }, steps })
    say(await flows.startFlow(flow).catch((error) => error.message))`)
  expect(said).toMatch(/Write what the bot does/)
}, 30_000)
