import { createCodeMode } from 'loopzero-agents/code-mode'
import { createQuickJsSandbox } from 'loopzero-agents/code-mode-quickjs'
import { createWebFetchTool } from 'loopzero-agents/tools'
import type { CustomTool } from 'loopzero-sdk'

import { ACTS_WHEN_READ, actsWhenRead } from './reading.js'

/** Time for a slow site and some work on what it sends. */
const RUN_MS = 60_000
const FETCH_MS = 20_000
const MOST_CHARS = 20_000

const LANGUAGE =
  'Use this to count, add up, sort or compare data, such as a CSV file or a list on a page: a number you work out in your head may be wrong. The code is JavaScript, not Python. It is the body of an async function: await every call, and end with `return <value>`. Only what it returns comes back, so return the answer and not the data. It can read public pages with `const file = await api.web_fetch({ url })`, whose text is `file.content`, and it reaches nothing else: no files, no other network and no packages.'

const { tool, instructions } = createCodeMode({
  name: 'calculate',
  // The page as the site sends it. A script needs no reading view.
  tools: [createWebFetchTool({ defaultTimeoutMs: FETCH_MS })],
  // A thread of its own, so a script that never ends does not hold the app.
  sandbox: createQuickJsSandbox({ isolation: 'worker', timeoutMs: RUN_MS, maxCalls: 30 }),
  onPermissionRequest: ({ args }) =>
    actsWhenRead((args as { url?: unknown } | undefined)?.url)
      ? { granted: false, reason: ACTS_WHEN_READ }
      : { granted: true },
  maxResultChars: MOST_CHARS,
})

/** Lets a bot work out an answer in code, in an engine that holds nothing of this machine. */
export const calculateTool: CustomTool = { ...tool, description: `${LANGUAGE}\n\n${instructions}` }
