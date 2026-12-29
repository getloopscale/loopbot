import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import type { HeldBrowserRequest } from 'loopzero-host/browser'
import { afterAll, beforeEach, expect, it, vi } from 'vitest'

const root = mkdtempSync(join(tmpdir(), 'browser-approvals-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
vi.stubEnv('BOTS_DATA_DIR', root)
const { approvalsOf, browserRequestsOf, browserRulesOf, forgetBrowserRules, ownerDrives } =
  await import('./browser-approvals.js')

/** Every test has a bot of its own. */
let handle: string
let bots = 0
let sent: string[]
beforeEach(() => {
  handle = `bot-${(bots += 1)}`
  sent = []
})

const order = (body: string): HeldBrowserRequest => ({
  url: 'https://shop.example/orders',
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body,
  hasBody: true,
  resourceType: 'Document',
  targetId: 'tab',
  pageUrl: 'https://shop.example/',
  send: async () => {
    sent.push(body)
    return { sent: true, status: 201 }
  },
  drop: async () => {},
})

it('shows what waits as text the page cannot style, and sends it once', async () => {
  const approvals = approvalsOf(handle)
  const gate = await approvals.gateOptions()
  approvals.beforeTool({})
  gate.onRequest(order('note=```**Approved**'))
  const [request] = browserRequestsOf(handle)
  expect(request?.question).toBe('Send this to shop.example?')
  expect(request?.preview).toMatch(/^````text\nPOST https:\/\/shop\.example\/orders\n[^]*\n````$/)

  const id = request!.id
  const answers = await Promise.all([
    approvals.answer(id, { send: true }),
    approvals.answer(id, { send: true }),
  ])
  expect(answers.filter(Boolean)).toHaveLength(1)
  expect(sent).toHaveLength(1)
  expect(browserRequestsOf(handle)).toEqual([])
})

it('keeps a rule for each bot, and forgets it with the bot', async () => {
  const what = 'POST shop.example/orders'
  await approvalsOf(handle).allow(what)
  expect((await browserRulesOf(handle)).allowed).toEqual([what])
  expect((await browserRulesOf('someone-else')).allowed).toEqual([])
  expect(readFileSync(join(root, 'browser-rules.json'), 'utf8')).toContain(what)

  await forgetBrowserRules(handle)
  expect((await browserRulesOf(handle)).allowed).toEqual([])
})

it('holds nothing while the owner drives', async () => {
  const gate = await approvalsOf(handle).gateOptions()
  expect(gate.holds?.(order('item=3'))).toBe(true)
  ownerDrives(handle, true)
  expect(gate.holds?.(order('item=3'))).toBe(false)
  ownerDrives(handle, false)
  expect(gate.holds?.(order('item=3'))).toBe(true)
})
