import {
  A2ACardNotFoundError,
  A2AUnauthorizedError,
  createA2ATool,
  findA2AAgent,
} from 'loopzero-agents/a2a'
import { z } from 'zod'

import type { AssistantView } from '../../shared/bots.js'
import { APPROVAL_WAIT_MS } from './approvals.js'
import { jsonFile } from './store.js'
import { type Bot, freeHandle } from './team.js'

const assistantSchema = z.object({
  /** Short: the model reads the tool as `assistant_<id>`. */
  id: z.string(),
  /** The name on its card. */
  name: z.string(),
  url: z.string(),
  token: z.string(),
  asks: z.boolean(),
})
type Assistant = z.infer<typeof assistantSchema>

/** The personal assistants each bot gives work to, by handle. */
const file = jsonFile<Record<string, Assistant[]>>(
  'assistants.json',
  z.record(z.string(), z.array(assistantSchema)),
  () => ({}),
)

const readAssistants = async (handle: string) => (await file.read())[handle] ?? []

const change = (handle: string, next: (all: Assistant[]) => Assistant[]) =>
  file.update((all) => ({ ...all, [handle]: next(all[handle] ?? []) }))

/** The assistant was not connected. The message is for the owner. */
export class AssistantError extends Error {}

const CHECK_MS = 10_000
/** An assistant may browse or wait for its own owner before it answers. */
const ANSWER_MS = 10 * 60_000

const authOf = (token: string) => (token === '' ? {} : { auth: { bearer: token } })

/** What the assistant calls itself. It comes from outside, so it stays one short line. */
const nameOf = (said: string) => said.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Assistant'

/**
 * Connect any assistant that speaks A2A, such as OpenClaw, Hermes Agent or LoopClaw. It is found by its
 * card, and its token is tried without giving it work, so a wrong one is not kept.
 */
export async function connectAssistant(
  handle: string,
  { address, token }: { address: string; token: string },
): Promise<void> {
  let name: string
  try {
    const signal = AbortSignal.timeout(CHECK_MS)
    const found = await findA2AAgent({ address, ...authOf(token), signal })
    await found.checkAccess(signal)
    name = nameOf(found.name)
  } catch (error) {
    if (error instanceof A2AUnauthorizedError) {
      throw new AssistantError('This assistant does not accept the token.')
    }
    if (error instanceof A2ACardNotFoundError) {
      throw new AssistantError(
        `No assistant answers at ${address}. Check that it is running and that A2A is on.`,
      )
    }
    const reason = error instanceof Error ? error.message : String(error)
    throw new AssistantError(`This assistant did not answer: ${reason}`)
  }
  await change(handle, (all) => {
    const others = all.filter((one) => one.url !== address)
    const taken = others.map((one) => one.id)
    return [...others, { id: freeHandle(name, taken), name, url: address, token, asks: true }]
  })
}

export async function setAssistantAsks(handle: string, id: string, asks: boolean): Promise<void> {
  await change(handle, (all) => all.map((one) => (one.id === id ? { ...one, asks } : one)))
}

export async function disconnectAssistant(handle: string, id: string): Promise<void> {
  await change(handle, (all) => all.filter((one) => one.id !== id))
}

export async function disconnectAssistantsOf(handle: string): Promise<void> {
  await file.update(({ [handle]: _gone, ...rest }) => rest)
}

/** What the screen shows. The token stays on the server. */
export async function assistantsOf(handle: string): Promise<AssistantView[]> {
  return (await readAssistants(handle)).map(({ token: _token, ...view }) => view)
}

/** The assistant behind a tool the model called, or `undefined` for any other tool. */
export const assistantToolOf = (tool: string): string | undefined =>
  /^assistant_([a-z0-9-]+)$/.exec(tool)?.[1]

/**
 * The assistants of a bot as its agent takes them. An assistant acts with accounts of its own, where
 * nothing here can hold it back, so the owner is asked before it gets the work.
 */
export async function assistantAccessOf(bot: Bot) {
  return (await readAssistants(bot.handle)).map(({ id, name, url, token, asks }) => ({
    name,
    tool: createA2ATool({
      name: `assistant_${id}`,
      description: `Give a piece of work to ${name}, a personal assistant of your owner that runs somewhere else, and get its answer. It cannot see this conversation, so write everything it needs.`,
      url,
      ...authOf(token),
      protocol: 'a2a',
      timeoutMs: ANSWER_MS,
    }),
    ...(asks && {
      approval: {
        question: `Let ${bot.profile.name} give this work to ${name}?`,
        timeout: APPROVAL_WAIT_MS,
        onTimeout: 'abort' as const,
      },
    }),
  }))
}
