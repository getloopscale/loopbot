import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { BrowserRequest, HeldBrowserRequest } from 'loopzero-host/browser'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'browser-approvals-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
const approvals = await import('./browser-approvals.js')

/** Every test has a bot of its own. */
let handle: string
let bots = 0
let ownerDrives: boolean
let gate: Awaited<ReturnType<typeof approvals.gateFor>>
let sent: string[]
let dropped: string[]

/** What the gate below the page does with a request: it holds it, or it goes. */
function page(
  method: string,
  path: string,
  body?: string,
  resourceType = 'Document',
): 'held' | 'went' {
  const url = `https://shop.example${path}`
  const asked: BrowserRequest = {
    url,
    method,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    ...(body === undefined ? {} : { body }),
    hasBody: body !== undefined,
    resourceType,
    targetId: 'tab',
    pageUrl: 'https://shop.example/',
  }
  if (gate.holds?.(asked) !== true) return 'went'
  const held: HeldBrowserRequest = {
    ...asked,
    send: async () => {
      sent.push(`${method} ${path}`)
      return { sent: true, status: 201 }
    },
    drop: async () => void dropped.push(`${method} ${path}`),
  }
  gate.onRequest(held)
  return 'held'
}

beforeEach(async () => {
  handle = `bot-${(bots += 1)}`
  ownerDrives = false
  sent = []
  dropped = []
  gate = await approvals.gateFor(handle, () => ownerDrives)
})

const waiting = () => approvals.browserRequestsOf(handle)
const answer = (send: boolean, always = false) =>
  approvals.answerBrowser(handle, waiting()[0]!.id, { send, always })

it('sends what the owner approved, once, and tells the bot', async () => {
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3&note=two+words')
  const told = approvals.afterBrowserTool(handle)

  const [request] = waiting()
  expect(request?.preview).toContain('item: 3\nnote: two words')
  expect(sent).toEqual([])

  const both = await Promise.all([answer(true), answer(true)])
  expect(both.filter(Boolean)).toHaveLength(1)
  expect(sent).toEqual(['POST /orders'])
  expect(await told).toEqual([expect.stringContaining('answered 201')])
  expect(waiting()).toEqual([])
})

it('drops what the owner refused, and does not ask again when the bot insists', async () => {
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  const told = approvals.afterBrowserTool(handle)
  await answer(false)
  expect(await told).toEqual([expect.stringContaining('the owner said no')])

  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  expect(waiting()).toEqual([])
  expect(await approvals.afterBrowserTool(handle)).toEqual([
    expect.stringContaining('already said no'),
  ])
  expect(sent).toEqual([])
  expect(dropped).toHaveLength(2)
})

it('tells the bot what the owner decided before its click was over', async () => {
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  await answer(true)
  expect(await approvals.afterBrowserTool(handle)).toEqual([
    expect.stringContaining('the owner approved it'),
  ])
  approvals.beforeBrowserTool(handle, {})
  expect(await approvals.afterBrowserTool(handle)).toEqual([])
})

it('asks again for something refused when a new turn wants it', async () => {
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  await answer(false)
  approvals.newBrowserTurn(handle)
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  expect(waiting()).toHaveLength(1)
})

it('asks once for a request the page makes twice', () => {
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders', 'item=3')
  page('POST', '/orders', 'item=3')
  expect(waiting()).toHaveLength(1)
  expect(dropped).toHaveLength(1)
})

it('drops what a page sends by itself, until the owner always allows it', async () => {
  page('POST', '/beacon')
  page('POST', '/beacon')
  expect(waiting()).toEqual([])
  expect(dropped).toHaveLength(2)
  const what = 'POST shop.example/beacon'
  expect((await approvals.browserRulesOf(handle)).stopped).toEqual([{ what, times: 2 }])

  await approvals.allowInBrowser(handle, what)
  expect(page('POST', '/beacon')).toBe('went')
  expect(page('POST', '/orders')).toBe('held')
  expect((await approvals.browserRulesOf(handle)).allowed).toEqual([what])

  await approvals.askAgainInBrowser(handle, what)
  expect(page('POST', '/beacon')).toBe('held')
})

it('leaves the owner alone while they drive', () => {
  ownerDrives = true
  expect(page('POST', '/login')).toBe('went')
})

it('lets nothing wait for a browser that is gone', async () => {
  let gone = () => {}
  const exited = new Promise<void>((done) => (gone = done))
  approvals.gateIsUp(handle, { setLiveHosts: async () => {}, exited })
  approvals.beforeBrowserTool(handle, {})
  page('POST', '/orders')
  const told = approvals.afterBrowserTool(handle)
  gone()
  expect(await told).toEqual([expect.stringContaining('the browser closed')])
  expect(waiting()).toEqual([])
})

it('refuses an address that is not of the web', () => {
  const problem = (url: string) => approvals.beforeBrowserTool(handle, { url })
  expect(problem('file:///etc/passwd')).toBeDefined()
  expect(problem('javascript:fetch("/orders",{method:"POST"})')).toBeDefined()
  expect(problem('chrome://settings')).toBeDefined()
  expect(problem('https://shop.example')).toBeUndefined()
})

it('drops the measurements a page sends about itself, without asking the owner', () => {
  approvals.beforeBrowserTool(handle, {})
  expect(page('POST', '/stats', '{"heap":0.3}', 'Ping')).toBe('held')
  expect(waiting()).toEqual([])
  expect(sent).toEqual([])
  expect(dropped).toEqual(['POST /stats'])
})
