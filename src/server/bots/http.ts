import { z } from 'zod'

import { FlowError } from './flows.js'
import { type Bot, chatOf, findBot } from './team.js'

/** A refusal the screen shows as it is. */
export function refuse(status: number, message: string): Response {
  return Response.json({ error: { message } }, { status })
}

/** What `work` gives, or the sentence of a `FlowError` as a refusal. */
export async function orRefuse<T>(work: () => Promise<T>): Promise<T | Response> {
  try {
    return await work()
  } catch (error) {
    if (error instanceof FlowError) return refuse(422, error.message)
    throw error
  }
}
export const flowGone = () => refuse(404, 'This flow is no longer there.')

export const handleParam = z.object({ handle: z.string() })
/** Which conversation of the bot, by its id. Absent: the main one. */
export const chatQuery = z.object({ chat: z.string().max(200).optional() })
export const itemParams = z.object({ handle: z.string(), id: z.string() })

/** Answer for the bot in the URL, or say it is gone. */
export async function withBot<T>(
  handle: string,
  work: (bot: Bot) => T | Promise<T>,
): Promise<T | Response> {
  const bot = await findBot(handle)
  return bot === undefined ? refuse(404, 'This bot is no longer in the team.') : await work(bot)
}

/** Answer for the bot in the URL in one of its conversations, or say which of the two is gone. */
export const withChat = <T>(
  handle: string,
  chat: string | undefined,
  work: (bot: Bot) => T | Promise<T>,
): Promise<T | Response> =>
  withBot(handle, async (bot) => {
    const there = chatOf(bot, chat)
    return there === undefined
      ? refuse(404, 'This conversation is no longer there.')
      : await work(there)
  })

/** The address the owner has LoopBot open at, which a service sends them back to. */
export const originOf = (request: Request): string =>
  new URL(process.env.LOOPBOT_URL ?? request.headers.get('origin') ?? request.url).origin
