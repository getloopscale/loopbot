import { mcpToolApprovals } from 'loopzero-agents/bridge'
import { connectMcpServer, type McpTool } from 'loopzero-sdk/mcp'
import { ConnectionProviderError, ConnectionRequiredError } from 'loopzero-connect'
import type { McpHttpServerConfig } from 'loopzero-sdk'
import { z } from 'zod'

import type { AppView } from '../../shared/bots.js'
import {
  accountServer,
  accountsNotAt,
  connectAccount,
  hasSignIn,
  isConnected,
  keepOnlyAccounts,
  type SignInStep,
} from './accounts.js'
import { APPROVAL_WAIT_MS } from './approvals.js'
import { jsonFile } from './store.js'
import { type Bot, freeHandle } from './team.js'

const appSchema = z.object({
  /** Short, with no `_`: the model reads a tool as `mcp_<id>_<tool>`. */
  id: z.string(),
  name: z.string(),
  url: z.string(),
  token: z.string(),
  /** The account of the owner it uses, in place of a token. */
  account: z.string().optional(),
  /** The tools the owner saw when connecting. One the app adds later waits for a new look. */
  tools: z.array(z.string()),
  /** Those of `tools` that only read, in the app's own word. */
  reads: z.array(z.string()).default([]),
  asks: z.boolean(),
  /** The owner takes the app's word, so only what changes something waits. */
  readsFreely: z.boolean().default(false),
})
type App = z.infer<typeof appSchema>

/** The apps each bot may use, by handle. */
const file = jsonFile<Record<string, App[]>>(
  'apps.json',
  z.record(z.string(), z.array(appSchema)),
  () => ({}),
)

const readApps = async (handle: string) => (await file.read())[handle] ?? []

const change = (handle: string, next: (apps: App[]) => App[]) =>
  file.update((all) => ({ ...all, [handle]: next(all[handle] ?? []) }))

type Address = Pick<App, 'url' | 'token' | 'account'>

async function configOf({ url, token, account }: Address): Promise<McpHttpServerConfig> {
  if (account !== undefined) return await accountServer(account)
  return { url, ...(token === '' ? {} : { headers: { Authorization: `Bearer ${token}` } }) }
}

const GITHUB_HOST = 'api.githubcopilot.com'

/** Reads the GitHub access of a bot, fresh each time. `undefined` when it has no GitHub. */
export async function gitHubAccessOf(handle: string): Promise<(() => Promise<string>) | undefined> {
  const app = (await readApps(handle)).find((one) => new URL(one.url).host === GITHUB_HOST)
  if (app === undefined) return undefined
  return async () => {
    const { headers } = await configOf(app)
    const token = new Headers(headers).get('authorization')?.replace(/^bearer /i, '')
    if (token === undefined) throw new Error(signInAgain(app.name))
    return token
  }
}

/** The name the model calls a tool by, or `undefined` for a name that cannot be written that way. */
function callName(id: string, tool: string): string | undefined {
  const name = `mcp_${id}_${tool}`
  return /^[\w-]{1,64}$/.test(name) ? name : undefined
}

/** The app and the tool behind a name the model called, or `undefined` for a tool of our own. */
export function appToolOf(name: string): { app: string; tool: string } | undefined {
  const [, app, tool] = /^mcp_([a-z0-9-]+)_(.+)$/.exec(name) ?? []
  return app === undefined || tool === undefined ? undefined : { app, tool }
}

const signInAgain = (name: string) => `${name} needs you to sign in again.`

const readerSchema = z.object({ annotations: z.object({ readOnlyHint: z.literal(true) }) })

async function toolsAt(
  app: Address & Pick<App, 'id' | 'name'>,
): Promise<Pick<App, 'tools' | 'reads'>> {
  let offered: McpTool[]
  try {
    const connection = await connectMcpServer(app.id, await configOf(app))
    try {
      offered = await connection.listTools()
    } finally {
      await connection.close()
    }
  } catch (error) {
    if (error instanceof ConnectionRequiredError) throw new AppError(signInAgain(app.name))
    const reason = error instanceof Error ? error.message : String(error)
    throw new AppError(`${app.name} did not answer: ${reason}`)
  }
  const usable = offered.filter((one) => callName(app.id, one.name) !== undefined)
  if (usable.length === 0) throw new AppError(`${app.name} has no tool a bot can use.`)
  const readers = usable.filter((one) => readerSchema.safeParse(one).success)
  return { tools: usable.map((one) => one.name), reads: readers.map((one) => one.name) }
}

/** The app could not be connected. The message is for the owner. */
export class AppError extends Error {}

/**
 * Connect an app over MCP. It is asked for its tools first, so a wrong address is not kept. An app that
 * has the owner sign in answers with where to go.
 */
export async function connectApp(
  handle: string,
  asked: { name: string; url: string; token: string },
  origin: string,
): Promise<SignInStep> {
  const mine = (await readApps(handle)).map((one) => one.id)
  // One account serves the whole team, so its id is not free for another address.
  const taken = [...mine, ...(await accountsNotAt(asked.url))]
  const app = { ...asked, id: freeHandle(asked.name.slice(0, 16), taken) }
  try {
    const found = await toolsAt(app)
    await change(handle, (apps) => [...apps, { ...app, ...found, asks: true, readsFreely: false }])
    return { step: 'done' }
  } catch (error) {
    if (app.token !== '' || !(await hasSignIn(app.url))) throw error
    return await connectAccountApp(handle, app, origin)
  }
}

/** Connect an app the owner signs in to. The bot gets it now, or when the sign-in ends. */
export async function connectAccountApp(
  handle: string,
  asked: { id: string; name: string; url: string; client?: { id: string; secret: string } },
  origin: string,
): Promise<SignInStep> {
  const next = await connectAccount(asked, handle, origin)
  if (next.step === 'done') await addAccountApp(handle, asked)
  return next
}

/** Give a bot the app of an account the owner is signed in to. */
export async function addAccountApp(
  handle: string,
  { id, name, url }: { id: string; name: string; url: string },
): Promise<void> {
  const app = { id, name, url, token: '', account: id }
  const found = await toolsAt(app)
  await change(handle, (apps) => {
    const { asks = true, readsFreely = false } = apps.find((one) => one.id === id) ?? {}
    return [...apps.filter((one) => one.id !== id), { ...app, ...found, asks, readsFreely }]
  })
}

/** Look at the app again, for tools that came or went. */
export async function refreshApp(handle: string, id: string): Promise<void> {
  const app = (await readApps(handle)).find((one) => one.id === id)
  if (app === undefined) throw new AppError('This app was already disconnected.')
  const found = await toolsAt(app)
  await change(handle, (apps) => apps.map((one) => (one.id === id ? { ...one, ...found } : one)))
}

export async function setAppAsks(
  handle: string,
  id: string,
  choice: Partial<Pick<App, 'asks' | 'readsFreely'>>,
): Promise<void> {
  await change(handle, (apps) => apps.map((one) => (one.id === id ? { ...one, ...choice } : one)))
}

export async function disconnectApp(handle: string, id: string): Promise<void> {
  await change(handle, (apps) => apps.filter((one) => one.id !== id))
  await forgetUnusedAccounts()
}

export async function disconnectAppsOf(handle: string): Promise<void> {
  await file.update(({ [handle]: _gone, ...rest }) => rest)
  await forgetUnusedAccounts()
}

/** The last bot to lose an app ends the owner's sign-in to it. */
async function forgetUnusedAccounts(): Promise<void> {
  const used = Object.values(await file.read()).flatMap((apps) => apps.map((one) => one.account))
  await keepOnlyAccounts(used.filter((one) => one !== undefined))
}

/** What the screen shows. The token stays on the server. */
export async function appsOf(handle: string): Promise<AppView[]> {
  return await Promise.all(
    (await readApps(handle)).map(async ({ token: _token, account, ...view }) => ({
      ...view,
      signedOut: account !== undefined && !(await isConnected(account)),
    })),
  )
}

/** The apps of a bot as its agent takes them: only the known tools, each with its question. */
export async function appAccessOf(bot: Bot) {
  const servers: Record<string, McpHttpServerConfig> = {}
  const problems: string[] = []
  const apps: App[] = []
  for (const app of await readApps(bot.handle)) {
    try {
      servers[app.id] = { ...(await configOf(app)), tools: { include: app.tools } }
      apps.push(app)
    } catch (error) {
      // The bot goes on with its other apps, and says which one it is missing.
      if (error instanceof ConnectionRequiredError) problems.push(signInAgain(app.name))
      else if (error instanceof ConnectionProviderError) {
        problems.push(`${app.name} cannot be reached now (${error.code}).`)
      } else throw error
    }
  }
  const questions = apps.flatMap((app) =>
    (app.asks ? app.tools : []).flatMap((tool) => {
      if (app.readsFreely && app.reads.includes(tool)) return []
      const name = callName(app.id, tool)
      if (name === undefined) return []
      const question = `Let ${bot.profile.name} use ${tool} in ${app.name}?`
      return [[name, { question, timeout: APPROVAL_WAIT_MS, onTimeout: 'abort' as const }]]
    }),
  )
  return { servers, problems, approvals: mcpToolApprovals(Object.fromEntries(questions)) }
}
