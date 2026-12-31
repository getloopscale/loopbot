import { createCodeMode } from 'loopzero-agents/code-mode'
import { createQuickJsSandbox } from 'loopzero-agents/code-mode-quickjs'
import { createWebFetchTool } from 'loopzero-agents/tools'
import type { CustomTool } from 'loopzero-sdk'
import { tool } from 'loopzero/server/define'
import { z } from 'zod'

import type { Row } from './conversation.js'
import { ACTS_WHEN_READ, actsWhenRead } from './reading.js'
import { copiedRows, seenPages } from './seen-pages.js'

/** Time for a slow site and some work on what it sends. */
const RUN_MS = 60_000
const FETCH_MS = 20_000
const MOST_CHARS = 20_000

const LANGUAGE =
  'Use this to count, add up, sort or compare data, such as a CSV file or a list on a page: a number you work out in your head may be wrong. The code is JavaScript, not Python. It is the body of an async function: await every call, and end with `return <value>`. Only what it returns comes back, so return the answer and not the data. It can read public pages with `const file = await api.web_fetch({ url })`, whose text is `file.content`. What your browser showed, also behind a sign-in, it gets with `const pages = await api.browser_pages({})`: a list in the order you looked, each with `url`, `text` and `rows`, the cells of every table row as text, header included. Look at every page first. Then pick the rows in the code too, by the words in their cells, and never copy rows or numbers into it. It reaches nothing else: no files, no other network and no packages.'

/** Lets a bot work out an answer in code, in an engine that holds nothing of this machine. */
export function calculateTool(conversation: () => readonly Row[]): CustomTool {
  const browserPages = tool('browser_pages')
    .describe('The pages your browser showed in this work, in order.')
    .input(z.object({}))
    .execute(() => seenPages(conversation()))
    .build()
  const { tool: calculate, instructions } = createCodeMode({
    name: 'calculate',
    // The page as the site sends it. A script needs no reading view.
    tools: [createWebFetchTool({ defaultTimeoutMs: FETCH_MS }), browserPages],
    // A thread of its own, so a script that never ends does not hold the app.
    sandbox: createQuickJsSandbox({ isolation: 'worker', timeoutMs: RUN_MS, maxCalls: 30 }),
    onPermissionRequest: ({ args }) =>
      actsWhenRead((args as { url?: unknown } | undefined)?.url)
        ? { granted: false, reason: ACTS_WHEN_READ }
        : { granted: true },
    maxResultChars: MOST_CHARS,
  })
  return {
    ...calculate,
    description: `${LANGUAGE}\n\n${instructions}`,
    handler: (input, context) => {
      const problem = copiedRows(String(input.code), seenPages(conversation()))
      return problem ?? calculate.handler(input, context)
    },
  }
}
