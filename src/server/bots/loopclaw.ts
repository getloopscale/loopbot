import { createA2ATool } from 'loopzero-agents/a2a'
import { z } from 'zod'

import { jsonFile } from './store.js'

const loopClawSchema = z.object({
  /** Where its agent-to-agent door is. */
  url: z.string(),
  token: z.string(),
})

/** The LoopClaw each bot speaks for, by handle. */
const file = jsonFile<Record<string, z.infer<typeof loopClawSchema>>>(
  'loopclaw.json',
  z.record(z.string(), loopClawSchema),
  () => ({}),
)

/** The LoopClaw did not take the connection. The message is for the owner. */
export class LoopClawError extends Error {}

const CHECK_MS = 10_000
/** LoopClaw gives a task two minutes, and answers by then one way or the other. */
const ANSWER_MS = 150_000

/**
 * Asks for something no LoopClaw does, which costs no turn: one that takes the token refuses it as a
 * request, and one that does not refuses it as a caller.
 */
async function check(url: string, token: string): Promise<void> {
  let answer: Response
  try {
    answer = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'loopbot/check' }),
      redirect: 'error',
      signal: AbortSignal.timeout(CHECK_MS),
    })
  } catch {
    throw new LoopClawError(`Nothing answers at ${url}. Check that LoopClaw is running.`)
  }
  if (answer.status === 401) throw new LoopClawError('LoopClaw does not accept this token.')
  const { success } = z
    .object({ jsonrpc: z.literal('2.0') })
    .safeParse(await answer.json().catch(() => undefined))
  if (!success) {
    throw new LoopClawError(
      'This LoopClaw takes no work from other agents. Start it with LOOPCLAW_A2A_TOKEN set.',
    )
  }
}

export async function connectLoopClaw(
  handle: string,
  { address, token }: { address: string; token: string },
): Promise<void> {
  const url = new URL('/a2a', address).href
  await check(url, token)
  await file.update((all) => ({ ...all, [handle]: { url, token } }))
}

export async function disconnectLoopClaw(handle: string): Promise<void> {
  await file.update(({ [handle]: _gone, ...rest }) => rest)
}

/** The address of a bot's LoopClaw. The token stays on the server. */
export async function loopClawOf(handle: string): Promise<string | undefined> {
  const known = (await file.read())[handle]
  return known === undefined ? undefined : new URL(known.url).origin
}

/** The way a bot gives work to its LoopClaw, or `undefined` for one that has none. */
export async function loopClawTool(handle: string) {
  const known = (await file.read())[handle]
  if (known === undefined) return undefined
  return createA2ATool({
    name: 'ask_loopclaw',
    description:
      'Give a piece of work to your LoopClaw and get its answer. It reads the files of the machine it runs on and the web. It cannot see this conversation, so write everything it needs.',
    url: known.url,
    auth: { bearer: known.token },
    protocol: 'jsonrpc',
    timeoutMs: ANSWER_MS,
  })
}
