import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import {
  type BrowserConnection,
  type BrowserInput,
  browserMcpServer,
  type BrowserScreencast,
  createSharedBrowser,
  listBrowserTabs,
  type SharedBrowser,
  startBrowserScreencast,
} from 'loopzero-host/browser'

import { approvalsOf, ownerDrives } from './browser-approvals.js'
import { launchComputer } from './computer.js'
import { DATA_DIR } from './store.js'
import type { Bot } from './team.js'

/** What the owner is looking at, and the size of the page behind the picture. */
interface Screen {
  cast: BrowserScreencast
  width: number
  height: number
}

/** On `globalThis` for the reason the scheduler is: see `routines.ts`. */
const SLOT = Symbol.for('app.bots.browsers')
const shared = globalThis as {
  [SLOT]?: {
    browsers: Map<string, SharedBrowser>
    screens: Map<string, Screen>
    /** The browsers the owner took over: when each is given back, and how to give it back. */
    taken: Map<string, { back: Promise<void>; giveBack: () => void }>
  }
}
const open = () => (shared[SLOT] ??= { browsers: new Map(), screens: new Map(), taken: new Map() })

/** The browser of a bot. It keeps its cookies in its own folder, so a login lasts. */
function browserOf(handle: string): SharedBrowser {
  const { browsers } = open()
  const known = browsers.get(handle)
  if (known !== undefined) return known
  const browser = createSharedBrowser(join(DATA_DIR, 'browsers', handle), async (profileDir) => {
    const approvals = approvalsOf(handle)
    const computer = await launchComputer(profileDir, await approvals.gateOptions())
    approvals.attach(computer.gate)
    return computer
  })
  browsers.set(handle, browser)
  return browser
}

/** Why a computer did not start, for the owner. */
export function problemOf(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error)
  const start = 'The computer of this bot did not start.'
  return /ENOENT|docker daemon|docker\.sock/i.test(reason)
    ? `${start} Check that Docker is running on this machine.`
    : `${start} ${reason.slice(0, 600)}`
}

/** Open it once, so the owner hears of a problem now and not in the middle of a task. */
export async function tryBrowser(handle: string): Promise<{ problem?: string }> {
  try {
    await browserOf(handle).start()
    return {}
  } catch (error) {
    console.error(error)
    await closeBrowser(handle)
    return { problem: problemOf(error) }
  }
}

export async function closeBrowser(handle: string): Promise<void> {
  const { browsers, screens } = open()
  const browser = browsers.get(handle)
  browsers.delete(handle)
  screens.delete(handle)
  controlBrowser(handle, false)
  await browser?.close()
}

/** Close it for good. A later bot with the same name would find its logins in the folder. */
export async function forgetBrowser(handle: string): Promise<void> {
  await closeBrowser(handle)
  await rm(join(DATA_DIR, 'browsers', handle), { recursive: true, force: true })
}

export async function closeEveryBrowser(): Promise<void> {
  await Promise.all([...open().browsers.keys()].map(closeBrowser))
}

/** The browser as the agent of the bot takes it. */
export async function browserAccessOf(
  bot: Bot,
): Promise<Record<string, ReturnType<typeof browserMcpServer>>> {
  if (bot.browser !== true) return {}
  const { endpoint, headers } = await browserOf(bot.handle).connect()
  return {
    browser: browserMcpServer({
      mode: 'shared',
      cdpEndpoint: endpoint,
      cdpHeaders: headers,
      // One turn at a time, so the bot comes back to the page it left.
      tab: 'last',
      // A person clicks and types. Code of the model in a page would be one more thing to trust.
      deny: ['browser_evaluate'],
    }),
  }
}

const BOUNDARY = 'frame'
/** An `<img>` shows this kind of answer as a moving picture. */
export const SCREEN_TYPE = `multipart/x-mixed-replace; boundary=${BOUNDARY}`

/** How often to look for a tab the bot opened while the owner watches. */
const TAB_CHECK_MS = 2000

/** The tab the bot opened last. The browser lists the newest first, and starts with a blank one. */
async function currentTab(connection: BrowserConnection): Promise<string | undefined> {
  const tabs = await listBrowserTabs(connection)
  return (tabs.find((one) => one.url !== 'about:blank') ?? tabs[0])?.targetId
}

/** What the bot has on its screen, one picture for each change, until `signal` aborts. */
export async function watchBrowser(
  handle: string,
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const connection = await browserOf(handle).connect()
  const { screens } = open()

  async function* pictures() {
    // A browser draws a picture when the line after it arrives, so that line goes out with it.
    yield Buffer.from(`--${BOUNDARY}\r\n`)
    // Closing the page gives the browser back, so the bot never waits for someone who left.
    signal.addEventListener('abort', () => controlBrowser(handle, false), { once: true })
    while (!signal.aborted) {
      const targetId = await currentTab(connection)
      if (targetId === undefined) return
      const cast = await startBrowserScreencast(connection, { control: true, targetId })
      const screen: Screen = { cast, width: 0, height: 0 }
      screens.set(handle, screen)
      const stop = () => void cast.close()
      signal.addEventListener('abort', stop, { once: true })
      const timer = setInterval(() => {
        // A browser that is gone ends the pictures by itself.
        currentTab(connection).then((now) => now !== targetId && stop(), stop)
      }, TAB_CHECK_MS)
      try {
        for await (const { data, metadata } of cast) {
          screen.width = metadata.deviceWidth
          screen.height = metadata.deviceHeight
          const head = `content-type: image/jpeg\r\ncontent-length: ${data.length}\r\n\r\n`
          yield Buffer.concat([Buffer.from(head), data, Buffer.from(`\r\n--${BOUNDARY}\r\n`)])
        }
      } finally {
        clearInterval(timer)
        signal.removeEventListener('abort', stop)
        stop()
        if (screens.get(handle) === screen) screens.delete(handle)
      }
    }
  }
  return Readable.toWeb(Readable.from(pictures())) as ReadableStream<Uint8Array>
}

/** Take the browser over, or give it back. `false`: nobody is watching it. */
export function controlBrowser(handle: string, on: boolean): boolean {
  const { screens, taken } = open()
  taken.get(handle)?.giveBack()
  taken.delete(handle)
  ownerDrives(handle, false)
  if (!on) return true
  if (!screens.has(handle)) return false
  let giveBack = () => {}
  const back = new Promise<void>((done) => (giveBack = done))
  taken.set(handle, { back, giveBack })
  ownerDrives(handle, true)
  return true
}

export const isBrowserTool = (tool: string): boolean => tool.startsWith('mcp_browser_')

/** Before a bot uses a tool: a tool of its browser waits until the owner gives the browser back. */
export async function browserIsFree(handle: string, tool: string): Promise<void> {
  if (isBrowserTool(tool)) await open().taken.get(handle)?.back
}

/** Pass on what the owner did. A mouse position comes as a share of the picture, from 0 to 1. */
export async function driveBrowser(handle: string, input: BrowserInput): Promise<boolean> {
  const screen = open().screens.get(handle)
  if (screen === undefined) return false
  await screen.cast.input(
    input.type === 'mouse'
      ? { ...input, x: input.x * screen.width, y: input.y * screen.height }
      : input,
  )
  return true
}
