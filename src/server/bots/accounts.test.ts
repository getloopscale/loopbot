import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { STARTERS } from '../../shared/ready-made.js'

const root = mkdtempSync(join(tmpdir(), 'accounts-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
await import('./team.js')

let accounts: typeof import('./accounts.js')
let apps: typeof import('./apps.js')
let team: typeof import('./team.js')

/** An app that speaks MCP to whoever signed in, and the page where they do. */
let service: Server
let url: string
let valid: Set<string>
let challenge: string

const HOME = 'http://localhost:4310'

async function answer(
  path: string,
  body: string,
  authorization: string,
): Promise<[number, object]> {
  const base = new URL(url).origin
  if (path === '/.well-known/oauth-protected-resource/mcp') {
    return [200, { resource: url, authorization_servers: [base], scopes_supported: ['notes'] }]
  }
  if (path === '/.well-known/oauth-authorization-server') {
    return [
      200,
      {
        issuer: base,
        authorization_endpoint: `${base}/authorize`,
        token_endpoint: `${base}/token`,
        registration_endpoint: `${base}/register`,
        token_endpoint_auth_methods_supported: ['none'],
        code_challenge_methods_supported: ['S256'],
      },
    ]
  }
  if (path === '/register') return [201, { client_id: 'loopbot' }]
  if (path === '/token') {
    const verifier = new URLSearchParams(body).get('code_verifier') ?? ''
    if (createHash('sha256').update(verifier).digest('base64url') !== challenge) {
      return [400, { error: 'invalid_grant' }]
    }
    const token = `access-${valid.size}`
    valid.add(`Bearer ${token}`)
    return [200, { access_token: token, token_type: 'bearer', expires_in: 3600 }]
  }
  if (path !== '/mcp') return [404, {}]
  if (!valid.has(authorization)) return [401, {}]
  const { id, method } = JSON.parse(body) as { id?: number; method: string }
  if (id === undefined) return [202, {}]
  const result =
    method === 'initialize'
      ? {
          protocolVersion: '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'notes', version: '1.0.0' },
        }
      : { tools: [{ name: 'search', description: '', inputSchema: { type: 'object' } }] }
  return [200, { jsonrpc: '2.0', id, result }]
}

beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('BOTS_DATA_DIR', mkdtempSync(join(root, 'data-')))
  accounts = await import('./accounts.js')
  apps = await import('./apps.js')
  team = await import('./team.js')
  await team.addBot({ ...STARTERS[0]!.profile, enabled: true })
  valid = new Set()
  service = createServer((request, response) => {
    let body = ''
    request.on('data', (part: Buffer) => (body += part.toString()))
    request.on('end', () => {
      void answer(request.url ?? '', body, request.headers.authorization ?? '').then(
        ([status, json]) => {
          response.writeHead(status, { 'content-type': 'application/json' })
          response.end(JSON.stringify(json))
        },
      )
    })
  })
  await new Promise<void>((done) => service.listen(0, '127.0.0.1', done))
  url = `http://127.0.0.1:${(service.address() as AddressInfo).port}/mcp`
})
afterEach(() => service.close())

const give = async (
  account: Parameters<typeof apps.addAccountApp>[1],
  handle: string,
): Promise<undefined> => {
  await apps.addAccountApp(handle, account)
}
const visit = (link: string, isOwner = true) =>
  accounts.answerSignIn(new Request(new URL(link, HOME)), isOwner, give)

/** Go through the page of the service and come back, as the owner's browser does. */
async function signIn(name = 'Notes', handle = 'quill') {
  const next = await apps.connectApp(handle, { name, url, token: '' }, HOME)
  if (next.step !== 'visit') return next
  const page = new URL((await visit(next.url)).headers.get('location') ?? '')
  challenge = page.searchParams.get('code_challenge') ?? ''
  const back = new URL(page.searchParams.get('redirect_uri') ?? '')
  back.searchParams.set('state', page.searchParams.get('state') ?? '')
  back.searchParams.set('code', 'yes')
  return back.href
}
const quill = async () => (await team.findBot('quill'))!

describe('an app the owner signs in to', () => {
  it('reaches the bot that asked for it, with a question before every use', async () => {
    const back = await visit(String(await signIn()))
    expect(back.headers.get('location')).toBe(`${HOME}/?connected=notes&bot=quill`)

    expect(await apps.appsOf('quill')).toMatchObject([
      { id: 'notes', tools: ['search'], asks: true, signedOut: false },
    ])
    const access = await apps.appAccessOf(await quill())
    expect(access.servers.notes).toMatchObject({ headers: { Authorization: 'Bearer access-0' } })
    expect(Object.keys(access.approvals)).toEqual(['mcp_notes_search'])
  })

  it('is given to another bot without signing in again', async () => {
    await team.addBot({ ...STARTERS[0]!.profile, name: 'Scout', enabled: true })
    await visit(String(await signIn()))
    const asked = { id: 'notes', name: 'Notes', url }
    expect(await apps.connectAccountApp('scout', asked, HOME)).toEqual({ step: 'done' })
    expect(await apps.appsOf('scout')).toMatchObject([{ id: 'notes', signedOut: false }])

    // The sign-in goes with the last bot that used it.
    await apps.disconnectApp('quill', 'notes')
    expect(await accounts.isConnected('notes')).toBe(true)
    await apps.disconnectApp('scout', 'notes')
    expect(await accounts.isConnected('notes')).toBe(false)
  })

  it('connects nothing for someone who is not the owner', async () => {
    const link = String(await signIn())
    expect((await visit(link, false)).status).toBe(401)
    expect(await apps.appsOf('quill')).toEqual([])
  })

  it('keeps the access encrypted, and away from the screen', async () => {
    await visit(String(await signIn()))
    const stored = await readFile(join(process.env.BOTS_DATA_DIR ?? '', 'accounts.db'), 'latin1')
    expect(stored).not.toContain('access-0')
    expect(JSON.stringify(await apps.appsOf('quill'))).not.toContain('access-0')
  })

  it('is told apart from an app that answers nobody', async () => {
    url = new URL('/nothing', url).href
    await expect(signIn()).rejects.toThrow(/Notes did not answer/)
  })
})

describe('an account that needs an app of its own', () => {
  it('has the browser create the GitHub App, and takes it back once', async () => {
    const asked = { id: 'github', name: 'GitHub', url: 'https://api.githubcopilot.com/mcp/' }
    const next = await accounts.connectAccount(asked, 'quill', HOME)
    expect(next).toMatchObject({ step: 'form' })
    if (next.step !== 'form') return
    expect(JSON.parse(next.manifest)).toMatchObject({
      callback_urls: [`${HOME}/api/connect/github/callback`],
      public: false,
    })
    expect(await accounts.keepGitHubApp('code', 'someone-else')).toBeUndefined()
  })

  it('asks the owner for the one they make at Google, and then goes to the sign-in', async () => {
    const asked = { id: 'gmail', name: 'Gmail', url: 'https://gmailmcp.googleapis.com/mcp/v1' }
    expect(await accounts.connectAccount(asked, 'quill', HOME)).toEqual({
      step: 'client',
      callback: `${HOME}/api/connect/gmail/callback`,
    })
    const client = { id: 'id', secret: 'secret' }
    expect(await accounts.connectAccount({ ...asked, client }, 'quill', HOME)).toMatchObject({
      step: 'visit',
    })
  })
})
