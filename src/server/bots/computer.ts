import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

import { startSandboxBrowserObserver } from 'loopzero-agents/sandbox-backends'
import {
  type BrowserGate,
  type BrowserGateOptions,
  type LaunchedBrowser,
  startBrowserGate,
} from 'loopzero-host/browser'

/**
 * Starts the computer of a bot: Chromium in a Docker container of its own. Logins stay in
 * `profileDir`. It opens public sites only, so a page cannot lead the bot to a service of the owner's
 * machine or network. What a page sends waits at the gate, and the computer never runs without it.
 */
export async function launchComputer(
  profileDir: string,
  options: BrowserGateOptions,
): Promise<LaunchedBrowser & { gate: BrowserGate }> {
  const directory = resolve(profileDir)
  // The name comes from the folder, so two installations on one machine do not collide.
  const id = createHash('sha256').update(directory).digest('hex').slice(0, 16)
  const computer = await startSandboxBrowserObserver({
    name: `loopbot-computer-${id}`,
    profileDir: directory,
    blockPrivateNetwork: true,
    chromiumSandbox: true,
  })
  const { endpoint, headers, lifelineHeaders } = computer.cdp
  let gate: BrowserGate
  try {
    gate = await startBrowserGate({ endpoint, headers: lifelineHeaders }, options)
  } catch (error) {
    await computer.close()
    throw error
  }
  return {
    gate,
    endpoint,
    headers,
    exited: computer.exited,
    close: () => computer.close(),
  }
}
