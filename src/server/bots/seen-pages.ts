import { type BrowserPage, readBrowserPage } from 'loopzero-host/browser'

import { isBrowserTool } from './browser.js'
import { latestAnswersOf, type Row } from './conversation.js'

/** A few numbers, such as a price and a tax, belong in a script. A list of them was read by eye. */
const MOST_COPIED = 5

/** A page with more rows than this is not counted by eye. */
const MOST_BY_EYE = 10

const TAKE_ROWS = '`const rows = (await api.browser_pages({})).flatMap((page) => page.rows)`'

/** The numbers in a text. One digit is an index or a small amount in any script. */
const numbersIn = (text: string): number[] =>
  (text.match(/\d*\.?\d+/g) ?? []).filter((one) => one.length > 1).map(Number)

/** Said next to a long table, where the model decides how to go on. */
export function tableNote(answer: string): string | undefined {
  const rows = readBrowserPage(answer)?.rows.length ?? 0
  if (rows <= MOST_BY_EYE) return undefined
  return `This page has a table of ${rows} rows. To count, add up, sort or compare rows, open every page of it and then call \`calculate\`, which gets them all with ${TAKE_ROWS}. By eye, rows get lost.`
}

/** How to go on, when a script holds numbers the model copied from the rows of the pages. */
export function copiedRows(code: string, pages: readonly BrowserPage[]): string | undefined {
  const cells = pages.flatMap((one) => one.rows.flat())
  const shown = new Set(cells.flatMap((cell) => numbersIn(cell.replaceAll(',', ''))))
  const copied = numbersIn(code).filter((one) => shown.has(one))
  if (copied.length <= MOST_COPIED) return undefined
  const [header = [], first = []] = pages.find((one) => one.rows.length > 1)?.rows ?? []
  return `Not run: it holds ${copied.length} numbers copied from the pages by hand, and rows get lost that way. Pick the rows in the code: ${TAKE_ROWS}. Each row is a list of texts, such as ${JSON.stringify(header)} and ${JSON.stringify(first)}. Filter them there by every condition, then count and add up.`
}

/**
 * The pages the bot looked at in the last turn that used the browser, in order. A page it looked at
 * twice counts once, so that code adding up its rows is right.
 */
export function seenPages(rows: readonly Row[]): BrowserPage[] {
  const pages = latestAnswersOf(rows, isBrowserTool).flatMap((one) => readBrowserPage(one) ?? [])
  return [...new Map(pages.map((one) => [`${one.url}\n${one.text}`, one])).values()]
}
