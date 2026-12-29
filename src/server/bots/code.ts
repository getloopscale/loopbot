import { join } from 'node:path'

import { tool } from 'loopzero/server/define'
import { createRepositoryJobs, RepositoryJobRefusedError } from 'loopzero/server/repository-job'
import { z } from 'zod'

import type { CodingView } from '../../shared/bots.js'
import { modelConnection } from '../model/connection.js'
import { gitHubAccessOf } from './apps.js'
import { DATA_DIR } from './store.js'
import type { Bot } from './team.js'

/** LoopBot's own image has LoopCode, git and Node in it. */
export const codeJobs = createRepositoryJobs({
  dir: join(DATA_DIR, 'code'),
  image: process.env.LOOPBOT_IMAGE ?? 'ghcr.io/getloopscale/loopbot:latest',
  branchPrefix: 'loopbot/',
})

interface Coding extends CodingView {
  stop: AbortController
}
/** What LoopCode does now, by the handle of the bot that asked. On `globalThis`, as in `routines.ts`. */
const SLOT = Symbol.for('app.bots.coding')
const shared = globalThis as { [SLOT]?: Map<string, Coding> }
const coding = (shared[SLOT] ??= new Map())

export function codingOf(handle: string): CodingView | undefined {
  const now = coding.get(handle)
  return now && { repository: now.repository, step: now.step }
}

/** `false` when LoopCode is not working for this bot. */
export function stopCoding(handle: string): boolean {
  const now = coding.get(handle)
  now?.stop.abort(new Error('The owner stopped LoopCode.'))
  return now !== undefined
}

/**
 * Gated in `agent.ts`: the owner sees the repository and the task, and decides before anything starts.
 * `undefined` for a bot that has no GitHub.
 */
export async function writeCodeTool(bot: Bot, model: string) {
  const gitHubToken = await gitHubAccessOf(bot.handle)
  if (gitHubToken === undefined) return undefined
  return (
    tool('write_code')
      .describe(
        'Have LoopCode, a coding agent, change a repository on GitHub and open a pull request. It works on a clone of its own, runs the tests, and pushes to a branch of its own. To change a pull request it opened before, give its number. It takes minutes. Use it for any change to code, in place of the tools of GitHub that write files.',
      )
      .input(
        z.object({
          repository: z.string().describe('owner/name'),
          pullRequest: z
            .number()
            .int()
            .positive()
            .optional()
            .describe('The number of a pull request opened with this tool, to go on with it.'),
          task: z
            .string()
            .trim()
            .min(10)
            .describe(
              'What to change and how to know it is right. It cannot see this conversation.',
            ),
        }),
      )
      // After a crash the turn goes on, and this runs again with the same id: see `id` below.
      .idempotent()
      .execute(async ({ repository, pullRequest, task }, context) => {
        const stop = new AbortController()
        const now: Coding = { repository, step: 'Getting the repository', stop }
        coding.set(bot.handle, now)
        try {
          const { said, pullRequest: opened } = await codeJobs.run({
            repository,
            task,
            ...(pullRequest === undefined ? {} : { pullRequest }),
            author: { name: bot.profile.name, email: 'bot@loopbot.invalid' },
            agent: loopCode(model),
            gitHubToken,
            ...(context?.toolCallId === undefined ? {} : { id: context.toolCallId }),
            signal: AbortSignal.any([stop.signal, ...(context?.signal ? [context.signal] : [])]),
            onStep: (step) => {
              now.step = step
            },
          })
          const words =
            opened === undefined ? 'No pull request was opened.' : `Pull request: ${opened}`
          return `${words}\n\nLoopCode said:\n${said}`
        } catch (error) {
          if (stop.signal.aborted) {
            return 'Your owner stopped LoopCode before it finished, so there is nothing to show for it. Do not start it again unless they ask.'
          }
          if (error instanceof RepositoryJobRefusedError) return error.message
          throw error
        } finally {
          if (coding.get(bot.handle) === now) coding.delete(bot.handle)
        }
      })
      .build()
  )
}

function loopCode(model: string) {
  const { provider, key, rules } = modelConnection.confinedAccess(model)
  return {
    command: ['/app/node_modules/.bin/lpzcode', 'acp'] as const,
    env: {
      LOOPCODE_MODEL: model,
      // The clone is untrusted, and what it can reach is its container.
      LOOPCODE_TRUST_ALL_DIRS: '1',
    },
    files: { '.loopcode/auth.json': JSON.stringify({ provider, api_key: key }) },
    credentials: rules,
  }
}
