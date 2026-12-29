import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import {
  type Connections,
  ConnectionProviderError,
  type ConnectionServer,
  type ConnectionStore,
  createConnectHandler,
  createGitHubApp,
  defineConnections,
  githubAppForm,
  mcpProvider,
} from 'loopzero-connect'
import { createSqliteConnectionStore } from 'loopzero-connect/sqlite'
import { z } from 'zod'

import { READY_ACCOUNTS, type ReadyAccount } from '../../shared/ready-accounts.js'
import { DATA_DIR, jsonFile } from './store.js'

/** The accounts belong to the owner, and each bot is given the ones it may use: see `apps.ts`. */
const OWNER = 'owner'
export const CONNECT_PATH = '/api/connect'

const accountSchema = z.object({
  name: z.string(),
  url: z.string(),
  /** The app that asks for the sign-in, for a service that does not make one by itself. */
  client: z.object({ id: z.string(), secret: z.string().optional() }).optional(),
  /** The bot the owner is connecting it for. It gets the app when the sign-in ends. */
  wantedBy: z.string().optional(),
})
type Account = z.infer<typeof accountSchema>

const file = jsonFile<{ secret: string; accounts: Record<string, Account>; githubState?: string }>(
  'accounts.json',
  z.object({
    /** Encrypts the sign-ins in `accounts.db`. */
    secret: z.string(),
    accounts: z.record(z.string(), accountSchema),
    /** What GitHub has to bring back with the app it makes. */
    githubState: z.string().optional(),
  }),
  () => ({ secret: randomBytes(32).toString('hex'), accounts: {} }),
)

let store: ConnectionStore | undefined
function openStore(): ConnectionStore {
  mkdirSync(DATA_DIR, { recursive: true })
  return (store ??= createSqliteConnectionStore({ path: join(DATA_DIR, 'accounts.db') }))
}

const readyOf = (id: string): ReadyAccount | undefined =>
  READY_ACCOUNTS.find((one) => one.id === id)

function providerOf(id: string, { url, client }: Account) {
  const ready = readyOf(id)
  return mcpProvider({
    url,
    clientName: 'LoopBot',
    ...(client === undefined
      ? {}
      : { client: { id: client.id, ...(client.secret && { secret: client.secret }) } }),
    ...(ready?.scopes === undefined ? {} : { scopes: ready.scopes }),
    // Google gives a sign-in that lasts only when it is asked to.
    ...(ready?.client === 'google' && {
      authorizationParams: { access_type: 'offline', prompt: 'consent' },
    }),
  })
}

async function connections(): Promise<Connections> {
  // Written on first use, so the secret that sealed a sign-in is the one that opens it.
  const { secret, accounts } = await file.update((all) => all)
  const providers = Object.fromEntries(
    Object.entries(accounts).map(([id, account]) => [id, providerOf(id, account)]),
  )
  return defineConnections({ providers, store: openStore(), secret })
}

const change = (id: string, next: (account: Account | undefined) => Account) =>
  file.update((all) => ({
    ...all,
    accounts: { ...all.accounts, [id]: next(all.accounts[id]) },
  }))

/** What the browser has to do so that the owner signs in. */
export type SignInStep =
  | { step: 'done' }
  | { step: 'visit'; url: string }
  /** Send `manifest` to `action` as a form. */
  | { step: 'form'; action: string; manifest: string }
  /** Ask the owner for the app they make at Google, which returns to `callback`. */
  | { step: 'client'; callback: string }

/** Begin connecting an account for a bot. `origin` is the address the owner has LoopBot open at. */
export async function connectAccount(
  asked: { id: string; name: string; url: string; client?: { id: string; secret: string } },
  handle: string,
  origin: string,
): Promise<SignInStep> {
  const { id, name, url, client } = asked
  await change(id, (known) => ({
    ...known,
    name,
    url,
    ...(client && { client }),
    wantedBy: handle,
  }))
  if (client === undefined && (await isConnected(id))) return { step: 'done' }

  const needs = readyOf(id)?.client
  const { accounts } = await file.read()
  if (needs === undefined || accounts[id]?.client !== undefined) {
    return { step: 'visit', url: `${CONNECT_PATH}/${id}/start` }
  }
  const callback = `${origin}${CONNECT_PATH}/${id}/callback`
  if (needs === 'google') return { step: 'client', callback }

  const state = randomBytes(16).toString('hex')
  await file.update((all) => ({ ...all, githubState: state }))
  const form = githubAppForm({
    // A name is taken once on all of GitHub.
    name: `LoopBot ${state.slice(0, 6)}`,
    homepage: origin,
    redirectUrl: `${origin}/?github=made`,
    callbackUrl: callback,
    setupUrl: `${origin}/`,
    permissions: { contents: 'write', issues: 'write', pull_requests: 'write', actions: 'read' },
    state,
  })
  return { step: 'form', ...form }
}

/** Keep the app GitHub made. Returns the page where the owner chooses the repositories. */
export async function keepGitHubApp(code: string, state: string): Promise<string | undefined> {
  const { githubState } = await file.read()
  if (githubState === undefined || githubState !== state) return undefined
  await file.update(({ githubState: _used, ...rest }) => rest)
  const { client, installUrl } = await createGitHubApp(code)
  await change('github', (known) => ({
    name: 'GitHub',
    url: readyOf('github')?.url ?? '',
    ...known,
    client: { id: client.id, ...(client.secret && { secret: client.secret }) },
  }))
  return installUrl
}

/** Whether the app at `url` says where its accounts sign in. */
export async function hasSignIn(url: string): Promise<boolean> {
  try {
    await mcpProvider({ url, clientName: 'LoopBot', client: { id: 'none' } }).start({
      provider: 'app',
      userId: OWNER,
      redirectUri: 'http://localhost/',
      state: 'none',
    })
    return true
  } catch (error) {
    if (error instanceof ConnectionProviderError || error instanceof TypeError) return false
    throw error
  }
}

export async function isConnected(id: string): Promise<boolean> {
  const all = await (await connections()).list(OWNER)
  return all.some((one) => one.provider === id && one.connected)
}

/** The app of an account with the owner's access. Throws when the owner has to sign in again. */
export async function accountServer(id: string): Promise<ConnectionServer> {
  const all = await (await connections()).connectionTools({ userId: OWNER, providers: [id] })
  const server = all[id]
  if (server === undefined) throw new Error(`No account "${id}"`)
  return server
}

/** The ids of the accounts at another address. */
export async function accountsNotAt(url: string): Promise<string[]> {
  const { accounts } = await file.read()
  return Object.entries(accounts).flatMap(([id, one]) => (one.url === url ? [] : [id]))
}

/** Forget the other sign-ins, and tell each service. The app made for one stays, to sign in again. */
export async function keepOnlyAccounts(used: readonly string[]): Promise<void> {
  const all = await connections()
  for (const { provider, connected } of await all.list(OWNER)) {
    if (!connected || used.includes(provider)) continue
    try {
      await all.disconnect(OWNER, provider)
    } catch (error) {
      if (!(error instanceof ConnectionProviderError)) throw error
      // Forgotten here already. The owner can end it on the service's own page.
      console.warn(`[accounts] ${provider} did not end the sign-in: ${error.code}`)
    }
  }
}

/** The two addresses a browser visits to sign in. `onConnected` gives the app to the bot that asked. */
export async function answerSignIn(
  request: Request,
  isOwner: boolean,
  /** Returns why the bot did not get the app. */
  onConnected: (
    account: { id: string; name: string; url: string },
    handle: string,
  ) => Promise<string | undefined>,
): Promise<Response> {
  const handle = createConnectHandler(await connections(), {
    basePath: CONNECT_PATH,
    userId: () => (isOwner ? OWNER : null),
    ...(process.env.LOOPBOT_URL && { origin: process.env.LOOPBOT_URL }),
    onError: ({ provider, code }) => console.warn(`[accounts] ${provider}: ${code}`),
  })
  const response = await handle(request)
  const id = /\/([^/]+)\/callback$/.exec(new URL(request.url).pathname)?.[1] ?? ''
  const location = response.headers.get('location')
  const account = (await file.read()).accounts[id]
  if (location === null || account?.wantedBy === undefined) return response
  // Back at the bot the owner was connecting it for.
  const back = new URL(location)
  back.searchParams.set('bot', account.wantedBy)
  if (back.searchParams.has('connected')) {
    const problem = await onConnected({ id, ...account }, account.wantedBy)
    if (problem !== undefined) back.searchParams.set('connect_error', problem)
  }
  return new Response(null, { status: 302, headers: { location: back.href } })
}
