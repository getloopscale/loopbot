import { createHash, randomBytes } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { rootCertificates } from 'node:tls'

import {
  type CredentialRule,
  removeSandboxContainers,
  startEgressProxy,
} from 'loopzero-sdk/sandbox'
import { createACPTool } from 'loopzero/server/agent'

import { DATA_DIR } from '../bots/store.js'
import type { ModelAccess } from '../model/connection.js'
import { mayUseApi, mayUseGit, type PullRequestTarget } from './github-access.js'

const JOBS_DIR = join(DATA_DIR, 'code')
/** Tells the jobs of this installation from those of another on the same machine. */
const LABEL = { 'loopbot-code': createHash('sha256').update(JOBS_DIR).digest('hex').slice(0, 16) }
/** LoopBot's own image has LoopCode and git in it. */
const IMAGE = process.env.LOOPBOT_IMAGE ?? 'ghcr.io/getloopscale/loopbot:latest'
const LONGEST_MS = 45 * 60_000

/** Where a build finds its dependencies. Anything else a job tries to reach is refused. */
const PACKAGE_HOSTS = ['registry.npmjs.org', 'pypi.org', 'files.pythonhosted.org']
const BASIC = 'loopbot-github-basic'
const BEARER = 'loopbot-github-bearer'

const DO_IT =
  'Do the task, run the tests that cover it, and commit. Then push the branch with "git push -u origin HEAD"'
const ALONE =
  'You can push to this branch only. Nobody can answer questions while you work, so decide and say what you decided.'
const NEW_WORK = `You are in a fresh clone of the repository, on a new branch made for this work. ${DO_IT} and open a pull request with:

  open-pull-request "<title>" "<description>"

The description says what changed and what you ran to check it. ${ALONE} If the task cannot be done, do not open a pull request, and say why.`
const MORE_WORK = `You are in a fresh clone of the repository, on the branch of a pull request that is open. "git log origin/HEAD.." shows what it has. ${DO_IT}, which updates the pull request. Do not open another one, and do not rewrite its commits. ${ALONE} If the task cannot be done, do not push, and say why.`

export interface CodeJob extends PullRequestTarget {
  readonly task: string
  /** The branch is there already, with an open pull request. */
  readonly goesOn: boolean
  /** Signs the commits. */
  readonly author: string
  readonly model: string
  readonly access: ModelAccess
  readonly gitHubToken: () => Promise<string>
  readonly signal?: AbortSignal | undefined
}

/**
 * Has LoopCode do a task on a repository, in a container of its own. The container has no network but a
 * proxy, which adds the owner's GitHub and model access to the requests this job may make: what runs
 * in there never holds either. Resolves to what LoopCode said at the end.
 */
export async function runCodeJob(job: CodeJob): Promise<string> {
  await clearCodeJobs()
  const id = randomBytes(6).toString('hex')
  const folder = join(JOBS_DIR, id)
  const [exit, home, work] = ['exit', 'home', 'work'].map((name) => join(folder, name)) as [
    string,
    string,
    string,
  ]
  for (const one of [exit, home, work]) await mkdir(one, { recursive: true, mode: 0o700 })
  await writeFile(
    join(home, 'auth.json'),
    JSON.stringify({ provider: job.access.provider, api_key: job.access.key }),
    { mode: 0o600 },
  )
  const credentials = [...job.access.rules, ...gitHubRules(job)]
  const hosts = new Set([...credentials.map((one) => one.host), ...PACKAGE_HOSTS])
  const socketPath = join(exit, 'proxy.sock')
  const proxy = await startEgressProxy({
    allow: [...hosts].map((host) => ({ host, ports: [443] })),
    credentials,
    socketPath,
  })
  try {
    const authorities = join(exit, 'ca.pem')
    await writeFile(authorities, [...rootCertificates, proxy.caCertPem].join('\n'))
    const loopcode = createACPTool({
      name: 'loopcode',
      description: 'LoopCode',
      command: 'docker',
      args: containerArgs(job, { id, exit, home, work, socketPath, authorities }),
      cwd: work,
      timeoutMs: LONGEST_MS,
      // The container is the limit of what a command can do, and the proxy of what can leave it.
      onPermissionRequest: () => ({ granted: true }),
    })
    return String(
      await loopcode.handler(
        { message: `${job.goesOn ? MORE_WORK : NEW_WORK}\n\nThe task:\n${job.task}` },
        job.signal && { signal: job.signal },
      ),
    )
  } finally {
    await proxy.close()
    await rm(folder, { recursive: true, force: true })
  }
}

function gitHubRules(job: CodeJob): CredentialRule[] {
  return [
    {
      host: 'github.com',
      header: 'authorization',
      placeholder: BASIC,
      permit: mayUseGit(job),
      value: async () =>
        Buffer.from(`x-access-token:${await job.gitHubToken()}`).toString('base64'),
    },
    {
      host: 'api.github.com',
      header: 'authorization',
      placeholder: BEARER,
      permit: mayUseApi(job),
      value: job.gitHubToken,
    },
  ]
}

interface Place {
  readonly id: string
  readonly exit: string
  readonly home: string
  readonly work: string
  readonly socketPath: string
  readonly authorities: string
}

function containerArgs(job: CodeJob, place: Place): string[] {
  const { exit, home, work, authorities } = place
  const wayOut = 'http://127.0.0.1:3128'
  const env = {
    HOME: home,
    LOOPCODE_HOME: home,
    LOOPCODE_MODEL: job.model,
    // The clone is untrusted, and what it can reach is this container.
    LOOPCODE_TRUST_ALL_DIRS: '1',
    PATH: '/app/code-computer/bin:/app/node_modules/.bin:/usr/local/bin:/usr/bin:/bin',
    HTTPS_PROXY: wayOut,
    https_proxy: wayOut,
    NODE_USE_ENV_PROXY: '1',
    NODE_NO_WARNINGS: '1',
    NODE_EXTRA_CA_CERTS: authorities,
    GIT_SSL_CAINFO: authorities,
    SSL_CERT_FILE: authorities,
    GITHUB_BASIC: BASIC,
    GITHUB_BEARER: BEARER,
  }
  return [
    ...['run', '--rm', '--interactive', '--name', `loopbot-code-${place.id}`],
    ...Object.entries(LABEL).flatMap(([key, value]) => ['--label', `${key}=${value}`]),
    ...['--network', 'none', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges'],
    ...['--memory', '3g', '--pids-limit', '512'],
    ...['--user', `${process.getuid?.() ?? 1000}:${process.getgid?.() ?? 1000}`],
    ...['--volume', `${exit}:${exit}:ro`, '--volume', `${home}:${home}`],
    ...['--volume', `${work}:${work}`, '--workdir', work],
    ...Object.entries(env).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
    ...['--entrypoint', 'tini', IMAGE, '--', 'node', '/app/code-computer/enter.mjs'],
    ...[place.socketPath, job.repository, job.branch, job.author, job.goesOn ? 'go-on' : 'start'],
  ]
}

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('loopbot.code')
const shared = globalThis as { [SLOT]?: Promise<void> }

/** Clears what jobs left when LoopBot was killed in the middle of them. Once, before the first job. */
export function clearCodeJobs(): Promise<void> {
  return (shared[SLOT] ??= (async () => {
    await removeSandboxContainers(LABEL, { includeRunning: true })
    await rm(JOBS_DIR, { recursive: true, force: true })
  })())
}
