import { mkdir } from 'node:fs/promises'
import { setTimeout as sleep } from 'node:timers/promises'

import { tool } from 'loopzero/server/define'
import { DockerSandbox } from 'loopzero-sdk/sandbox'
import { createShellTool } from 'loopzero-sdk-tools'
import { z } from 'zod'

import { FILE_TOOLS, GIVEN } from '../../shared/files.js'
import { folderOf, readKept } from './files.js'

/** LoopBot's own image, which is on the machine already and has Python, Node and git in it. */
const IMAGE = process.env.LOOPBOT_IMAGE ?? 'ghcr.io/getloopscale/loopbot:latest'

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.commands')
const shared = globalThis as { [SLOT]?: Map<string, number> }
const running = (shared[SLOT] ??= new Map())

/**
 * A command runs in a container that sees the files of this bot and nothing else. It has no network, so
 * it cannot send, publish or leak anything, and needs no yes of the owner.
 */
class BotSandbox extends DockerSandbox {
  constructor(private readonly handle: string) {
    super({ image: IMAGE, workDir: folderOf(handle), memoryMb: 1024, cpus: 1 })
  }

  override async execute(command: string, options?: { timeoutMs?: number }) {
    running.set(this.handle, (running.get(this.handle) ?? 0) + 1)
    try {
      return await super.execute(command, options)
    } finally {
      running.set(this.handle, (running.get(this.handle) ?? 1) - 1)
    }
  }
}

/**
 * The tools that open a file check where it leads first. A command could change that in between, so
 * they wait for the ones that run.
 */
export async function filesAreStill(handle: string, toolName: string): Promise<void> {
  if (toolName !== GIVE_FILE && !FILE_TOOLS.includes(toolName)) return
  while ((running.get(handle) ?? 0) > 0) await sleep(100)
}

const GIVE_FILE = 'give_file'

export async function commandToolsOf(handle: string) {
  await mkdir(folderOf(handle), { recursive: true, mode: 0o700 })
  return [
    createShellTool({
      name: 'run_command',
      projectRoot: folderOf(handle),
      sandbox: new BotSandbox(handle),
      defaultTimeoutMs: 60_000,
      description:
        'Run a shell command on your own computer. It has Python 3 (standard library), Node and git, and starts in the folder with the files your owner sent, where what you write stays. It has no internet. Use it to work through data, write programs and make files.',
    }),
    tool(GIVE_FILE)
      .describe(
        'Give your owner a file you made with a command. It is the only way they get it, so use it for each file they asked for.',
      )
      .input(z.object({ path: z.string().describe('The name of the file, in the first folder.') }))
      .execute(async ({ path }) =>
        (await readKept(handle, path)) === undefined
          ? `There is no file ${path} you can give. It has to be in the first folder, and no larger than 10 MB.`
          : `${GIVEN} /api/bots/${handle}/files/${encodeURIComponent(path)}\nYour owner has it next to your answer. Do not write a link to it.`,
      )
      .build(),
  ]
}
