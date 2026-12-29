import { tool } from 'loopzero/server/define'
import { z } from 'zod'

import { branchToContinue, newBranch, repositoryOf } from '../code/github-access.js'
import { runCodeJob } from '../code/job.js'
import { modelAccessOf } from '../model/connection.js'
import { gitHubAccessOf } from './apps.js'
import type { Bot } from './team.js'

/**
 * Gated in `agent.ts`: the owner sees the repository and the task, and decides before anything starts.
 * `undefined` for a bot that has no GitHub.
 */
export async function writeCodeTool(bot: Bot, model: string) {
  const access = await gitHubAccessOf(bot.handle)
  if (access === undefined) return undefined
  return tool('write_code')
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
          .describe('What to change and how to know it is right. It cannot see this conversation.'),
      }),
    )
    .execute(async ({ repository: written, pullRequest, task }, context) => {
      const repository = repositoryOf(written)
      if (repository === undefined) return `"${written}" is not a repository on GitHub.`
      const branch =
        pullRequest === undefined
          ? newBranch()
          : branchToContinue(
              await gitHub(`/repos/${repository}/pulls/${pullRequest}`, await access()),
              repository,
            )
      if (branch === undefined) {
        return `Pull request ${pullRequest} is closed, or was not opened by LoopBot. Start a new one.`
      }
      const said = await runCodeJob({
        repository,
        branch,
        goesOn: pullRequest !== undefined,
        task,
        author: bot.profile.name,
        model,
        access: modelAccessOf(model),
        gitHubToken: access,
        signal: context?.signal,
      })
      const opened = await pullRequestFrom(repository, branch, await access())
      return `${opened === undefined ? 'No pull request was opened.' : `Pull request: ${opened}`}\n\nLoopCode said:\n${said}`
    })
    .build()
}

/** GitHub says whether there is a pull request. What the agent says about it is not proof. */
async function pullRequestFrom(
  repository: string,
  branch: string,
  token: string,
): Promise<string | undefined> {
  const [owner] = repository.split('/')
  const query = new URLSearchParams({ head: `${owner}:${branch}`, state: 'all' })
  const found = await gitHub(`/repos/${repository}/pulls?${query}`, token)
  return z.array(z.object({ html_url: z.string() })).parse(found)[0]?.html_url
}

async function gitHub(path: string, token: string): Promise<unknown> {
  const answer = await fetch(`https://api.github.com${path}`, {
    headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
  })
  if (!answer.ok) throw new Error(`GitHub answered ${answer.status} about the pull request.`)
  return answer.json()
}
